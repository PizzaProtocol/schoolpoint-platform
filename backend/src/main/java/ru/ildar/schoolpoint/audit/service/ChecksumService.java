package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.exception.AuditExportException;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Вычисление SHA-256 для данных экспорта.
 */
@Service
public class ChecksumService {

    public String sha256(byte[] data) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashBytes = digest.digest(data);
            return HexFormat.of().formatHex(hashBytes);
        } catch (NoSuchAlgorithmException e) {
            throw new AuditExportException("SHA-256 not available", e);
        }
    }
}
