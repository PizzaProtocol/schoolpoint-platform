package ru.ildar.schoolpoint.preference.enumeration;

/**
 * Landing page options.
 *
 * <p>Stored in the database and exchanged through the public API.
 * New values must be added in a backward-compatible manner.
 */
public enum LandingPage {
    DASHBOARD,
    USERS,
    SCHEDULE,
    JOURNAL
}
