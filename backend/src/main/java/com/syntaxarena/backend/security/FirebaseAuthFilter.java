package com.syntaxarena.backend.security;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseAuthException;
import com.google.firebase.auth.FirebaseToken;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Authenticates requests that carry a Firebase ID token in the
 * {@code Authorization: Bearer <token>} header. The principal is the Firebase
 * UID; the e-mail (if any) is kept as request details.
 */
public class FirebaseAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(FirebaseAuthFilter.class);
    private static final AtomicBoolean warnedNotInitialized = new AtomicBoolean(false);

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ") && header.length() > 7) {
            authenticate(header.substring(7).trim());
        }

        filterChain.doFilter(request, response);
    }

    private void authenticate(String idToken) {
        if (FirebaseApp.getApps().isEmpty()) {
            if (warnedNotInitialized.compareAndSet(false, true)) {
                log.warn("Firebase Admin SDK is not initialized; all /api requests will be rejected as unauthenticated. "
                        + "Set GOOGLE_APPLICATION_CREDENTIALS or run on GCP with a service account.");
            }
            return;
        }

        try {
            FirebaseToken decodedToken = FirebaseAuth.getInstance().verifyIdToken(idToken);
            UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                    decodedToken.getUid(), null, List.of());
            authentication.setDetails(decodedToken.getEmail());
            SecurityContextHolder.getContext().setAuthentication(authentication);
        } catch (FirebaseAuthException | IllegalArgumentException e) {
            log.debug("Rejected Firebase token: {}", e.getMessage());
            SecurityContextHolder.clearContext();
        }
    }
}
