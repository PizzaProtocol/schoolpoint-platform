package ru.ildar.schoolpoint.approval.enums;

public enum ApprovalAction {
    SUBMIT(ApprovalHistoryEvent.SUBMITTED),
    START_REVIEW(ApprovalHistoryEvent.REVIEW_STARTED),
    APPROVE(ApprovalHistoryEvent.APPROVED),
    REJECT(ApprovalHistoryEvent.REJECTED),
    CANCEL(ApprovalHistoryEvent.CANCELLED);

    private final ApprovalHistoryEvent historyEvent;

    ApprovalAction(ApprovalHistoryEvent historyEvent) {
        this.historyEvent = historyEvent;
    }

    public ApprovalHistoryEvent getHistoryEvent() {
        return historyEvent;
    }
}
