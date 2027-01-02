from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET

from accounts import views as accounts
from administration import views as administration
from announcements import views as announcements
from attendance import masses, views as attendance
from backup import views as backup
from cash import views as cash
from members import views as members
from notifications import views as notifications
from members import history
from feedback import views as feedback
from reports import views as reports
from songs import search
from songs import views as songs


@require_GET
def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("api/v1/health", health),
    path("api/v1/auth/register", accounts.register),
    path("api/v1/auth/login", accounts.login),
    path("api/v1/auth/logout", accounts.logout),
    path("api/v1/me", accounts.me),
    path("api/v1/attendance", attendance.bundle),
    path("api/v1/attendance/sync", attendance.sync),
    path("api/v1/notifications", notifications.mine),
    path("api/v1/feedback", feedback.entries),
    path("api/v1/feedback/<int:feedback_id>", feedback.entry),
    path("api/v1/notifications/read", notifications.mark_read),
    path("api/v1/announcements", announcements.publish),
    path("api/v1/announcements/<uuid:announcement_id>", announcements.remove),
    path("api/v1/me/member", members.my_member),
    path("api/v1/me/profile", members.my_profile),
    path("api/v1/choir", members.choir),
    path("api/v1/presidents", members.presidents),
    path("api/v1/presidents/<int:term_id>/end", members.end_president),
    path("api/v1/presidents/<int:term_id>", members.president_detail),
    path("api/v1/admin/dashboard", administration.dashboard),
    path("api/v1/admin/activity", administration.activity),
    path("api/v1/admin/sign-ins", administration.sign_ins),
    path("api/v1/admin/system", administration.system),
    path("api/v1/admin/trash", administration.trash),
    path("api/v1/admin/trash/<str:kind>/<uuid:item_id>/restore", administration.trash_restore),
    path("api/v1/alb", members.alb_history),
    path("api/v1/alb/<str:day>", members.alb_day),
    path("api/v1/alb/<str:day>/members/<uuid:member_id>", members.alb_member),
    path("api/v1/history", history.entries),
    path("api/v1/history/<int:item_id>", history.entry),
    path("api/v1/me/logins", accounts.my_logins),
    path("api/v1/backup", backup.backup),
    path("api/v1/reports/attendance", reports.attendance_summary),
    path("api/v1/reports/attendance.xlsx", reports.attendance_file),
    path("api/v1/reports/cash.xlsx", reports.cash_file),
    path("api/v1/reports/cash.pdf", reports.cash_pdf),
    path("api/v1/reports/cash", reports.cash_preview),
    path("api/v1/reports/members/<uuid:member_id>/sheet.pdf", reports.member_sheet_pdf),
    path("api/v1/me/dues/sheet.pdf", reports.my_sheet_pdf),
    path("api/v1/cash", cash.overview),
    path("api/v1/cash/entries", cash.create),
    path("api/v1/cash/entries/<uuid:entry_id>/void", cash.void),
    path("api/v1/cash/default", cash.set_default),
    path("api/v1/cash/treasurers", cash.treasurers),
    path("api/v1/cash/requests", cash.requests),
    path("api/v1/cash/requests/<uuid:request_id>/approve", cash.approve_request),
    path("api/v1/cash/requests/<uuid:request_id>/reject", cash.reject_request),
    path("api/v1/cash/requests/<uuid:request_id>/cancel", cash.cancel_request),
    path("api/v1/me/dues", cash.my_dues),
    path("api/v1/me/eligibility", attendance.my_eligibility),
    path("api/v1/masses", masses.masses),
    path("api/v1/masses/<int:mass_id>", masses.remove_mass),
    path("api/v1/library", songs.library),
    path("api/v1/schedule", attendance.schedule),
    path("api/v1/library/search", search.search),
    path("api/v1/library/channels", search.channels),
    path("api/v1/library/videos", search.videos),
    path("api/v1/songs", songs.create),
    path("api/v1/songs/<uuid:song_id>", songs.detail),
    path("api/v1/programme", songs.programme),
    path("api/v1/members", members.member_list),
    path("api/v1/members/import", members.member_import),
    path("api/v1/members/<uuid:member_id>", members.member_detail),
    path("api/v1/auth/totp/setup", accounts.totp_setup),
    path("api/v1/auth/totp/confirm", accounts.totp_confirm),
    path("api/v1/accounts", accounts.active_accounts),
    path("api/v1/accounts/pending", accounts.pending),
    path("api/v1/accounts/<uuid:user_id>/roles", accounts.roles),
    path("api/v1/accounts/<uuid:user_id>/stand-in", accounts.stand_in),
    path("api/v1/accounts/<uuid:user_id>/suspend", accounts.suspend),
    path("api/v1/accounts/<uuid:user_id>/approve", accounts.approve),
]
