import { getRequestIdentity } from "@/lib/identity";
import { hasPermission, resolveUserAccess } from "@/lib/admin-rbac";
import { listOfferRequests, offerRequestsTableReady } from "@/lib/offer-requests";
import { offerRequestNotifyEmail } from "@/lib/offer-request-config";

export const dynamic = "force-dynamic";

export default async function AdminOfferRequestsPage() {
  const identity = await getRequestIdentity();
  if (!identity.user) return null;

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  if (!hasPermission(access.permissions, "reports:export")) {
    return (
      <div className="rounded-2xl border border-[#e5decb] bg-white p-8 text-center">
        <h1 className="font-serif text-xl font-bold text-[#0f1d30]">Недостаточно прав</h1>
        <p className="mt-2 text-sm text-[#46566b]">Для списка заявок нужно право reports:export.</p>
      </div>
    );
  }

  const ready = await offerRequestsTableReady();
  const rows = ready ? await listOfferRequests(200) : [];
  const notify = offerRequestNotifyEmail();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0f1d30]">Заявки Pro и Квиз-найт</h1>
          <p className="mt-1 text-sm text-[#46566b]">
            Имя, контакт, тип заявки, организация, комментарий и дата. Письмо администратору пока не отправляется.
          </p>
        </div>
        <a
          href="/api/admin/offer-requests?format=csv"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0f1d30] px-4 text-sm font-semibold text-white"
        >
          Скачать CSV
        </a>
      </div>

      {!ready && (
        <p className="rounded-xl border border-[#e5decb] bg-[#f9f7f2] p-4 text-sm text-[#46566b]">
          Таблица заявок ещё не создана. Нужна миграция `web/drizzle/0014_offer_requests.sql`. На живую базу её пока не применяли.
        </p>
      )}

      <p className="text-sm text-[#46566b]">
        Адрес для писем: {notify ? notify : "не задан. Позже его можно указать в OFFER_REQUEST_NOTIFY_EMAIL."}
      </p>

      <div className="overflow-x-auto rounded-2xl border border-[#e5decb] bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[#f9f7f2] text-[#46566b]">
            <tr>
              <th className="px-3 py-2 font-semibold">Дата</th>
              <th className="px-3 py-2 font-semibold">Тип</th>
              <th className="px-3 py-2 font-semibold">Имя</th>
              <th className="px-3 py-2 font-semibold">Контакт</th>
              <th className="px-3 py-2 font-semibold">Организация</th>
              <th className="px-3 py-2 font-semibold">Комментарий</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-3 py-4 text-[#46566b]" colSpan={6}>
                  Заявок пока нет.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-t border-[#e5decb] align-top">
                  <td className="px-3 py-2 whitespace-nowrap">{row.createdAt.slice(0, 16).replace("T", " ")}</td>
                  <td className="px-3 py-2">{row.kind === "pro" ? "Pro" : "Квиз-найт"}</td>
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2">{row.contact}</td>
                  <td className="px-3 py-2">{row.organization || "—"}</td>
                  <td className="px-3 py-2">{row.message || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
