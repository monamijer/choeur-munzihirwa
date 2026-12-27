import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { avatar, button, el, errorText, field, form, show, showMe, tab } from "./auth.js";

const ZONE = "Africa/Lubumbashi";
export const VOICES = ["soprano", "alto", "tenor", "bass"];
const CHOOSABLE = ["birthplace", "sex", "guardian_name", "bio"];

export function voiceSelect(name, current = "", placeholder = t.voiceUnknown) {
  return el("label", {}, t.voice, el("select", { name },
    el("option", { value: "", textContent: placeholder }),
    ...VOICES.map((value) => el("option", { value, textContent: t[`voice_${value}`], selected: value === current }))));
}

function back() {
  return button(t.back, showMe, "link");
}

export async function showProfile() {
  tab("me");
  const response = await api("me/profile");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back());
  const profile = response.data;
  const sex = el("label", {}, t.sex, el("select", { name: "sex", required: true },
    el("option", { value: "", textContent: "" }),
    ...["F", "M"].map((value) => el("option", { value, textContent: t[`sex_${value}`], selected: profile.sex === value }))));
  const shown = CHOOSABLE.map((name) => el("label", { className: "check" },
    el("input", { type: "checkbox", name: `public_${name}`, checked: profile.public_fields.includes(name) }), t[name]));
  const bio = el("label", {}, t.bio, el("textarea", { name: "bio", maxLength: 280, rows: 3, value: profile.bio }));
  const notice = el("p", { role: "status" });
  show(
    el("div", { className: "profile" }, avatar(profile.full_name), el("h2", { textContent: profile.full_name }),
      el("small", { textContent: profile.voice_validated ? t[`voice_${profile.voice}`] : t.voiceUnknown })),
    form(t.myProfile, [
      field("birth_date", { type: "date", value: profile.birth_date ?? "", max: new Date().toLocaleDateString("sv") }),
      field("birthplace", { maxLength: 80, value: profile.birthplace }),
      sex,
      field("guardian_name", { maxLength: 120, value: profile.guardian_name }),
      bio,
      el("h3", { textContent: t.publicFields }), ...shown,
      el("small", { textContent: t.birthDatePublic }),
    ], t.save, async (values) => {
      const body = { birthplace: values.birthplace, sex: values.sex, guardian_name: values.guardian_name, bio: values.bio,
        public_fields: CHOOSABLE.filter((name) => `public_${name}` in values) };
      if (values.birth_date) body.birth_date = values.birth_date;
      const result = await api("me/profile", body, "PATCH");
      if (!result.ok) return result;
      notice.textContent = t.profileSaved;
    }),
    notice,
    back(),
  );
}

export async function showLogins() {
  tab("me");
  const response = await api("me/logins");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back());
  function when(at) {
    return new Date(at).toLocaleString(language, { timeZone: ZONE, dateStyle: "medium", timeStyle: "short" });
  }

  show(
    el("h2", { textContent: t.loginHistory }),
    response.data.length
      ? el("ul", {}, ...response.data.map((e) => el("li", {}, el("span", {}, el("strong", { textContent: t[`login_${e.result}`] ?? e.result }),
        el("small", { textContent: when(e.at) })))))
      : el("p", { textContent: t.noLogins }),
    back(),
  );
}

export async function showChoir() {
  tab("me");
  const response = await api("choir");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back());
  function birthday(iso) {
    if (!iso) return "";
    return new Date(`${iso}T12:00:00`).toLocaleDateString(language, { day: "numeric", month: "long" });
  }

  function line(member) {
    const parts = [member.voice && t[`voice_${member.voice}`], birthday(member.birth_date), member.birthplace];
    return parts.filter(Boolean).join(" · ");
  }

  show(
    el("h2", { textContent: t.choirDirectory }),
    response.data.length
      ? el("ul", {}, ...response.data.map((m) => el("li", {}, avatar(m.full_name),
        el("span", {}, el("strong", { textContent: m.full_name }), el("small", { textContent: line(m) }),
          ...(m.bio ? [el("small", { textContent: m.bio })] : [])))))
      : el("p", { textContent: t.noChoir }),
    back(),
  );
}
