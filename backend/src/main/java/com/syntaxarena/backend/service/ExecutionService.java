package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.ExecutionRequest;
import com.syntaxarena.backend.model.ExecutionResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.Locale;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Runs user code for Java, Python and JavaScript in a temporary directory.
 * <p>
 * Every process has a hard time limit, its output is capped, at most a few
 * programs run at once, and all temporary files are removed afterwards.
 * NOTE: this is process isolation only, not a security sandbox. Run the
 * backend in a locked-down container when exposing it publicly.
 */
@Service
public class ExecutionService {

    private static final Logger log = LoggerFactory.getLogger(ExecutionService.class);
    private static final Pattern PUBLIC_CLASS = Pattern.compile("public\\s+(?:final\\s+)?class\\s+(\\w+)");
    private static final int MAX_OUTPUT_BYTES = 64 * 1024;

    private final long runTimeoutSeconds;
    private final long compileTimeoutSeconds;
    private final Semaphore slots;

    public ExecutionService(
            @Value("${app.execution.run-timeout-seconds:5}") long runTimeoutSeconds,
            @Value("${app.execution.compile-timeout-seconds:20}") long compileTimeoutSeconds,
            @Value("${app.execution.max-concurrent:4}") int maxConcurrent) {
        this.runTimeoutSeconds = runTimeoutSeconds;
        this.compileTimeoutSeconds = compileTimeoutSeconds;
        this.slots = new Semaphore(Math.max(1, maxConcurrent));
    }

    public ExecutionResponse executeCode(ExecutionRequest request) {
        String language = request.getLanguage().trim().toLowerCase(Locale.ROOT);
        String code = request.getCode();
        String harness = request.getTestHarness();

        boolean acquired = false;
        Path workDir = null;
        try {
            acquired = slots.tryAcquire(10, TimeUnit.SECONDS);
            if (!acquired) {
                return new ExecutionResponse("", "The code runner is busy. Please try again in a moment.");
            }
            workDir = Files.createTempDirectory("syntaxarena-exec-");
            return switch (language) {
                case "python", "py" -> runScript(workDir, "main.py", withHarness(code, harness), "python3");
                case "javascript", "js", "node" -> runScript(workDir, "main.js", withHarness(code, harness), "node");
                case "java" -> runJava(workDir, code, harness);
                default -> new ExecutionResponse("", "Unsupported language: " + request.getLanguage());
            };
        } catch (IOException e) {
            log.warn("Execution failed for {}: {}", language, e.getMessage());
            return new ExecutionResponse("", "Execution failed: the " + language + " runtime is not available on the server.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new ExecutionResponse("", "Execution was interrupted.");
        } finally {
            if (acquired) {
                slots.release();
            }
            deleteQuietly(workDir);
        }
    }

    private ExecutionResponse runScript(Path workDir, String fileName, String source, String interpreter)
            throws IOException, InterruptedException {
        Path file = workDir.resolve(fileName);
        Files.writeString(file, source, StandardCharsets.UTF_8);
        ProcessResult result = run(workDir, runTimeoutSeconds, interpreter, file.toString());
        return result.toResponse(runTimeoutSeconds);
    }

    private ExecutionResponse runJava(Path workDir, String code, String harness)
            throws IOException, InterruptedException {
        String mainClass;
        Path[] sources;

        if (harness != null && !harness.isBlank()) {
            // The user's solution lives in Solution.java, the harness drives it from Main.java.
            Path solution = workDir.resolve("Solution.java");
            Path main = workDir.resolve("Main.java");
            Files.writeString(solution, code, StandardCharsets.UTF_8);
            Files.writeString(main, harness, StandardCharsets.UTF_8);
            sources = new Path[] { solution, main };
            mainClass = "Main";
        } else {
            Matcher matcher = PUBLIC_CLASS.matcher(code);
            mainClass = matcher.find() ? matcher.group(1) : "Main";
            Path source = workDir.resolve(mainClass + ".java");
            Files.writeString(source, code, StandardCharsets.UTF_8);
            sources = new Path[] { source };
        }

        String[] compileCommand = new String[sources.length + 3];
        compileCommand[0] = "javac";
        compileCommand[1] = "-d";
        compileCommand[2] = workDir.toString();
        for (int i = 0; i < sources.length; i++) {
            compileCommand[i + 3] = sources[i].toString();
        }

        ProcessResult compile = run(workDir, compileTimeoutSeconds, compileCommand);
        if (compile.timedOut) {
            return new ExecutionResponse("", "Compilation timed out after " + compileTimeoutSeconds + " seconds.");
        }
        if (compile.exitCode != 0) {
            return new ExecutionResponse("", "Compilation Error:\n" + compile.stderr);
        }

        ProcessResult result = run(workDir, runTimeoutSeconds,
                "java", "-Xmx256m", "-Xss8m", "-cp", workDir.toString(), mainClass);
        return result.toResponse(runTimeoutSeconds);
    }

    private ProcessResult run(Path workDir, long timeoutSeconds, String... command)
            throws IOException, InterruptedException {
        Process process = new ProcessBuilder(command)
                .directory(workDir.toFile())
                .start();
        process.getOutputStream().close(); // programs get an empty stdin

        // Drain both streams concurrently so a chatty program can never block on a full pipe.
        StreamCollector stdout = new StreamCollector(process.getInputStream());
        StreamCollector stderr = new StreamCollector(process.getErrorStream());
        Thread outThread = startDaemon(stdout, "exec-stdout");
        Thread errThread = startDaemon(stderr, "exec-stderr");

        boolean finished = process.waitFor(timeoutSeconds, TimeUnit.SECONDS);
        if (!finished) {
            process.descendants().forEach(ProcessHandle::destroyForcibly);
            process.destroyForcibly();
            process.waitFor(2, TimeUnit.SECONDS);
        }
        outThread.join(2000);
        errThread.join(2000);

        return new ProcessResult(finished ? process.exitValue() : -1, !finished, stdout.text(), stderr.text());
    }

    private static Thread startDaemon(Runnable task, String name) {
        Thread thread = new Thread(task, name);
        thread.setDaemon(true);
        thread.start();
        return thread;
    }

    private static String withHarness(String code, String harness) {
        return harness == null || harness.isBlank() ? code : code + "\n\n" + harness;
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null) {
            return;
        }
        try (Stream<Path> paths = Files.walk(dir)) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException ignored) {
                    // best effort cleanup
                }
            });
        } catch (IOException e) {
            log.debug("Could not clean up {}: {}", dir, e.getMessage());
        }
    }

    private record ProcessResult(int exitCode, boolean timedOut, String stdout, String stderr) {
        ExecutionResponse toResponse(long timeoutSeconds) {
            if (timedOut) {
                String error = stderr.isEmpty() ? "" : stderr + "\n";
                return new ExecutionResponse(stdout, error + "Time limit exceeded (" + timeoutSeconds + "s).");
            }
            return new ExecutionResponse(stdout, stderr);
        }
    }

    /** Reads a stream fully, keeping at most {@link #MAX_OUTPUT_BYTES}. */
    private static final class StreamCollector implements Runnable {
        private final InputStream in;
        private final ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        private volatile boolean truncated;

        StreamCollector(InputStream in) {
            this.in = in;
        }

        @Override
        public void run() {
            byte[] chunk = new byte[8192];
            try (in) {
                int read;
                while ((read = in.read(chunk)) != -1) {
                    int room = MAX_OUTPUT_BYTES - buffer.size();
                    if (room > 0) {
                        buffer.write(chunk, 0, Math.min(room, read));
                    }
                    if (read > room) {
                        truncated = true;
                    }
                }
            } catch (IOException ignored) {
                // stream closed because the process was killed
            }
        }

        String text() {
            String text = buffer.toString(StandardCharsets.UTF_8).stripTrailing();
            return truncated ? text + "\n... output truncated ..." : text;
        }
    }
}
