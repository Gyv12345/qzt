/** 回款计划状态: 0未回款 1部分回款 2已回款(text 为 crmDeal 命名空间的 i18n key) */
export const PLAN_STATUS: Record<number, { text: string; color: string }> = {
  0: { text: 'contract.payment.status.unpaid', color: 'default' },
  1: { text: 'contract.payment.status.partial', color: 'warning' },
  2: { text: 'contract.payment.status.paid', color: 'success' },
}

/** 合同审批状态(text 为 crmDeal 命名空间的 i18n key) */
export const APPROVAL_STATUS: Record<string, { text: string; color: string }> = {
  NONE: { text: 'contract.approvalStatus.none', color: 'default' },
  PROCESSING: { text: 'contract.approvalStatus.processing', color: 'processing' },
  APPROVING: { text: 'contract.approvalStatus.processing', color: 'processing' },
  APPROVED: { text: 'contract.approvalStatus.approved', color: 'success' },
  REJECTED: { text: 'contract.approvalStatus.rejected', color: 'error' },
  UNAPPROVED: { text: 'contract.approvalStatus.rejected', color: 'error' },
  REVOKED: { text: 'contract.approvalStatus.revoked', color: 'warning' },
}
