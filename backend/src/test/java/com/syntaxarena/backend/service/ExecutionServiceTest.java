package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.ExecutionRequest;
import com.syntaxarena.backend.model.ExecutionResponse;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ExecutionServiceTest {

    private final ExecutionService service = new ExecutionService(3, 30, 2);

    private static ExecutionRequest request(String language, String code, String harness) {
        ExecutionRequest request = new ExecutionRequest();
        request.setLanguage(language);
        request.setCode(code);
        request.setTestHarness(harness);
        return request;
    }

    @Test
    void runsJavaProgram() {
        ExecutionResponse response = service.executeCode(request("java",
                "public class Hello { public static void main(String[] a) { System.out.println(\"hi\"); } }", null));
        assertThat(response.getOutput()).isEqualTo("hi");
        assertThat(response.getError()).isEmpty();
    }

    @Test
    void runsJavaSolutionWithHarness() {
        String solution = "public class Solution { public int add(int a, int b) { return a + b; } }";
        String harness = "public class Main { public static void main(String[] a) {"
                + " System.out.println(new Solution().add(2, 3) == 5 ? \"Test Passed\" : \"Test Failed\"); } }";
        assertThat(service.executeCode(request("java", solution, harness)).getOutput()).isEqualTo("Test Passed");
    }

    @Test
    void reportsCompilationErrors() {
        ExecutionResponse response = service.executeCode(request("java", "public class Broken { int x = ; }", null));
        assertThat(response.getError()).startsWith("Compilation Error");
    }

    @Test
    void killsInfiniteLoopsAtTheTimeLimit() {
        long start = System.currentTimeMillis();
        ExecutionResponse response = service.executeCode(request("java",
                "public class Loop { public static void main(String[] a) { while (true) { } } }", null));
        assertThat(response.getError()).contains("Time limit exceeded");
        assertThat(System.currentTimeMillis() - start).isLessThan(30_000);
    }

    @Test
    void rejectsUnsupportedLanguages() {
        assertThat(service.executeCode(request("cobol", "DISPLAY 'HI'", null)).getError())
                .startsWith("Unsupported language");
    }
}
