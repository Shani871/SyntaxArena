package com.syntaxarena.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

// Authentication is handled by Firebase ID tokens (FirebaseAuthFilter), so the
// default in-memory user with a generated password is not needed.
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class SyntaxArenaApplication {

	public static void main(String[] args) {
		SpringApplication.run(SyntaxArenaApplication.class, args);
	}

}
