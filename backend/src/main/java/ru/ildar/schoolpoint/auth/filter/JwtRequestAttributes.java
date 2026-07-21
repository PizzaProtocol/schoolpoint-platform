package ru.ildar.schoolpoint.auth.filter;

public final class JwtRequestAttributes {

    public static final String AUTH_HEADER = "jwt.authHeader";
    public static final String RAW_TOKEN = "jwt.rawToken";

    private JwtRequestAttributes() {
    }
}
