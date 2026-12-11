/** Best-effort signal after a real platform operation has been saved. */
export function refreshEvaluationProgress() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("evaluation-business-saved"));
}

export const TARGET_CHECKS: Record<string, Record<string, string>> = {
  E1: { "dashboard.metric.active": "active_metric_engaged", "nav.credentials": "credentials_clicked", "nav.applications": "applications_clicked", "nav.profile": "profile_clicked" },
  E2: { "apply.template.details": "template_details_clicked", "template.issuer": "issuer_engaged", "template.prerequisites": "prerequisites_engaged" },
  E3: { "apply.template.continue": "continue_clicked", "apply.submit": "application_created" },
  E4: { "applications.item": "application_clicked", "application.status": "status_engaged", "application.timeline": "timeline_engaged" },
  E5: { "credential.details": "details_clicked", "credential.issuer": "issuer_engaged", "credential.status": "status_engaged" },
  E6A: { "credential.accept": "offer_accepted" }, E6B: { "credential.reject.confirm": "offer_rejected_with_reason" },
  E7A: { "credential.visibility.grade": "grade_hidden_and_restored", "credential.share.open": "public_view_opened" },
  E7B: { "credential.visibility.public": "visibility_disabled_and_restored", "credential.share.open": "public_view_opened" },
  E8: { "credential.share.dialog": "link_copied", "share.copy": "link_copied" },
  E9: { "profile.share": "link_copied", "profile.public.count": "public_count_engaged" },
  E10: { "notification.item": "notification_read", "settings.language": "language_changed_and_restored" },
  E11: { "account.menu": "account_menu_clicked", "account.signout": "signout_engaged" },
};
export function confirmedTargets(code: string, checks: Record<string, boolean>): string[] {
  return Object.entries(TARGET_CHECKS[code] ?? {}).filter(([, key]) => checks[key] === true).map(([target]) => target);
}
