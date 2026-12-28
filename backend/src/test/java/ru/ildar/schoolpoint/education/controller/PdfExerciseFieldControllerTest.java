package ru.ildar.schoolpoint.education.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import ru.ildar.schoolpoint.audit.service.AuditFailureHandler;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.diagnostics.AuthorizationDiagnosticService;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ErrorCodeHttpStatusResolver;
import ru.ildar.schoolpoint.common.exception.GlobalExceptionHandler;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.service.PdfExerciseAnswerService;
import ru.ildar.schoolpoint.education.application.service.PdfFieldService;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.media.application.service.MediaUploadService;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * E1.5: controller-level optimistic-locking contract — quoted HTTP ETag on all
 * mutating document endpoints and 409 BUSINESS_CONFLICT on stale expectedVersion.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("PdfExerciseFieldController: ETag / 409 expectedVersion contract (E1.5)")
class PdfExerciseFieldControllerTest {

    private static final Long EXERCISE_ID = 10L;
    private static final Long USER_ID = 1L;
    private static final UUID DOCUMENT_ID = UUID.fromString("11111111-1111-1111-1111-111111111111");

    @Mock
    private PdfFieldService pdfFieldService;
    @Mock
    private PdfExerciseDocumentPersistencePort pdfDocumentPort;
    @Mock
    private PdfExerciseAnswerService pdfExerciseAnswerService;
    @Mock
    private MediaUploadService mediaUploadService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        PdfExerciseFieldController controller = new PdfExerciseFieldController(
                pdfFieldService, pdfDocumentPort, pdfExerciseAnswerService, mediaUploadService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setCustomArgumentResolvers(new TestCurrentUserArgumentResolver(USER_ID))
                .setControllerAdvice(new GlobalExceptionHandler(
                        new ErrorCodeHttpStatusResolver(),
                        mock(AuthorizationDiagnosticService.class),
                        mock(AuditFailureHandler.class)))
                .build();
    }

    private void stubDocumentVersion(long version) {
        PdfExerciseDocumentEntity doc = mock(PdfExerciseDocumentEntity.class);
        when(doc.getVersion()).thenReturn(version);
        when(pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(DOCUMENT_ID, EXERCISE_ID))
                .thenReturn(Optional.of(doc));
    }

    private static PdfExerciseDocumentDto documentDto(long version) {
        return new PdfExerciseDocumentDto(
                DOCUMENT_ID, version, EXERCISE_ID, 99L,
                false, null, null, null, null, true, 2,
                null, List.of(), List.of(), null, "Test", "PDF", null, null);
    }

    private static String basePath() {
        return "/api/v1/exercises/" + EXERCISE_ID + "/pdf-documents/" + DOCUMENT_ID;
    }

    @Test
    @DisplayName("PUT /fields: ETag = quoted version+1 and expectedVersion forwarded")
    void replaceFieldsReturnsQuotedNextVersion() throws Exception {
        stubDocumentVersion(4L);
        List<PdfExerciseFieldDto> saved = List.of();
        when(pdfFieldService.bulkReplaceFields(eq(EXERCISE_ID), eq(DOCUMENT_ID), anyList(), eq(USER_ID), eq(4L)))
                .thenReturn(saved);

        mockMvc.perform(put(basePath() + "/fields")
                        .param("expectedVersion", "4")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[]"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ETAG, "\"5\""));

        verify(pdfFieldService).bulkReplaceFields(eq(EXERCISE_ID), eq(DOCUMENT_ID), anyList(), eq(USER_ID), eq(4L));
    }

    @Test
    @DisplayName("PUT /fields: stale expectedVersion → 409 BUSINESS_CONFLICT")
    void replaceFieldsStaleVersionReturns409() throws Exception {
        stubDocumentVersion(5L);
        when(pdfFieldService.bulkReplaceFields(eq(EXERCISE_ID), eq(DOCUMENT_ID), anyList(), eq(USER_ID), eq(3L)))
                .thenThrow(new BusinessException(
                        "Document " + DOCUMENT_ID + " version mismatch: expected 3, current 5",
                        "BUSINESS_CONFLICT"));

        mockMvc.perform(put(basePath() + "/fields")
                        .param("expectedVersion", "3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[]"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BUSINESS_CONFLICT"))
                .andExpect(jsonPath("$.message").value(
                        "Document " + DOCUMENT_ID + " version mismatch: expected 3, current 5"));
    }

    @Test
    @DisplayName("PUT /annotations: ETag = quoted version+1")
    void replaceAnnotationsReturnsQuotedNextVersion() throws Exception {
        stubDocumentVersion(7L);
        List<PdfExerciseAnnotationDto> saved = List.of();
        when(pdfFieldService.bulkReplaceAnnotations(eq(EXERCISE_ID), eq(DOCUMENT_ID), anyList(), eq(USER_ID), eq(7L)))
                .thenReturn(saved);

        mockMvc.perform(put(basePath() + "/annotations")
                        .param("expectedVersion", "7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[]"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ETAG, "\"8\""));
    }

    @Test
    @DisplayName("PUT /annotations: stale expectedVersion → 409 BUSINESS_CONFLICT")
    void replaceAnnotationsStaleVersionReturns409() throws Exception {
        stubDocumentVersion(8L);
        when(pdfFieldService.bulkReplaceAnnotations(eq(EXERCISE_ID), eq(DOCUMENT_ID), anyList(), eq(USER_ID), eq(6L)))
                .thenThrow(new BusinessException("Document version mismatch", "BUSINESS_CONFLICT"));

        mockMvc.perform(put(basePath() + "/annotations")
                        .param("expectedVersion", "6")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[]"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("BUSINESS_CONFLICT"));
    }

    @Test
    @DisplayName("PUT /source-page-indices: quoted ETag from fresh document version and fresh body version")
    void updateSourcePageIndicesReturnsQuotedFreshEtag() throws Exception {
        when(pdfFieldService.updateSourcePageIndices(eq(EXERCISE_ID), eq(DOCUMENT_ID), eq(List.of(0)), eq(USER_ID)))
                .thenReturn(documentDto(7L));
        stubDocumentVersion(8L);

        mockMvc.perform(put(basePath() + "/source-page-indices")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[0]"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ETAG, "\"8\""))
                .andExpect(jsonPath("$.version").value(8));
    }

    @Test
    @DisplayName("PUT /page-geometry: quoted ETag")
    void updatePageGeometryReturnsQuotedEtag() throws Exception {
        when(pdfFieldService.updatePageGeometry(eq(EXERCISE_ID), eq(DOCUMENT_ID), any(), eq(USER_ID)))
                .thenReturn(documentDto(11L));
        stubDocumentVersion(12L);

        mockMvc.perform(put(basePath() + "/page-geometry")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[{\"pageIndex\":0,\"widthPt\":612,\"heightPt\":792,\"rotation\":0,"
                                + "\"cropBoxX\":0,\"cropBoxY\":0,\"cropBoxWidth\":612,\"cropBoxHeight\":792}]"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ETAG, "\"12\""));
    }

    @Test
    @DisplayName("PUT /file: quoted ETag")
    void updateDocumentFileReturnsQuotedEtag() throws Exception {
        MediaAsset asset = mock(MediaAsset.class);
        when(asset.getId()).thenReturn(55L);
        when(mediaUploadService.uploadExercisePdf(any(), eq(USER_ID))).thenReturn(asset);
        when(pdfFieldService.updateDocumentFile(
                eq(EXERCISE_ID), eq(DOCUMENT_ID), eq(55L), eq(2), isNull(), eq(USER_ID), isNull()))
                .thenReturn(documentDto(14L));
        stubDocumentVersion(15L);
        MockMultipartFile file = new MockMultipartFile(
                "file", "doc.pdf", "application/pdf", new byte[]{0x25, 0x50, 0x44, 0x46});

        mockMvc.perform(multipart(HttpMethod.PUT, basePath() + "/file")
                        .file(file)
                        .param("pageCount", "2"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ETAG, "\"15\""));
    }
}
