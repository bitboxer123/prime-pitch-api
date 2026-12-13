export type MailMessage = {
  subject: string;
  text: string;
  html: string;
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function layout(title: string, paragraphs: string[], action: { label: string; url: string }, footnote: string): string {
  const body = paragraphs.map((text) => `<p style="margin:0 0 16px">${escapeHtml(text)}</p>`).join('');
  return `<!doctype html>
<html lang="ru">
  <body style="margin:0;padding:24px;background:#0D0303;font-family:Arial,sans-serif;color:#EFF8FF">
    <div style="max-width:480px;margin:0 auto;background:#1A1012;border-radius:16px;padding:32px">
      <h1 style="margin:0 0 16px;font-size:22px">${escapeHtml(title)}</h1>
      ${body}
      <p style="margin:24px 0">
        <a href="${escapeHtml(action.url)}" style="display:inline-block;background:#BBEF1F;color:#0D0303;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">${escapeHtml(action.label)}</a>
      </p>
      <p style="margin:0;font-size:12px;color:#9A9AA5">${escapeHtml(footnote)}</p>
    </div>
  </body>
</html>`;
}

export function emailVerificationMail(name: string, url: string, ttlHours: number): MailMessage {
  const lines = [`Здравствуйте, ${name}!`, 'Подтвердите адрес почты, чтобы активировать аккаунт Prime Pitch.'];
  const footnote = `Ссылка действует ${ttlHours} ч. Если вы не регистрировались, просто проигнорируйте письмо.`;
  return {
    subject: 'Подтвердите email — Prime Pitch',
    text: `${lines.join('\n\n')}\n\n${url}\n\n${footnote}`,
    html: layout('Подтвердите email', lines, { label: 'Подтвердить email', url }, footnote),
  };
}

export function passwordResetMail(name: string, url: string, ttlMinutes: number): MailMessage {
  const lines = [
    `Здравствуйте, ${name}!`,
    'Мы получили запрос на сброс пароля. Нажмите кнопку, чтобы придумать новый.',
  ];
  const footnote = `Ссылка действует ${ttlMinutes} мин и работает один раз. Если вы не запрашивали сброс, ничего не делайте — пароль останется прежним.`;
  return {
    subject: 'Сброс пароля — Prime Pitch',
    text: `${lines.join('\n\n')}\n\n${url}\n\n${footnote}`,
    html: layout('Сброс пароля', lines, { label: 'Задать новый пароль', url }, footnote),
  };
}
