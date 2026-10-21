import nodemailer, { Transporter } from "nodemailer";

const escaparHtml = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Envia e-mails por SMTP: por padrão o Gmail (SMTP_USER + SMTP_PASS com uma "senha de app").
 * Em produção é o Brevo (SMTP_HOST/SMTP_PORT), cujo login não é o remetente, daí o SMTP_FROM.
 * Sem credenciais, o e-mail só é impresso no log, para dar para testar localmente.
 */
export class EmailService {
  private readonly transporte?: Transporter;
  private readonly remetente?: string;

  constructor() {
    const usuario = process.env.SMTP_USER;
    const senha = process.env.SMTP_PASS;
    if (!usuario || !senha) {
      console.warn("SMTP_USER/SMTP_PASS não configurados: os e-mails serão apenas exibidos no log.");
      return;
    }
    this.remetente = `SimuLab <${process.env.SMTP_FROM || usuario}>`;
    this.transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT) || 465,
      secure: (Number(process.env.SMTP_PORT) || 465) === 465,
      auth: { user: usuario, pass: senha },
    });
  }

  async enviarConfirmacao(para: string, nome: string, link: string, minutos: number): Promise<void> {
    const assunto = "Confirme seu cadastro no SimuLab";
    const texto =
      `Olá, ${nome}!\n\nPara ativar sua conta no SimuLab, confirme seu e-mail neste link:\n${link}\n\n` +
      `O link vale por ${minutos} minutos. Depois disso, o cadastro e os seus dados são apagados ` +
      `e será preciso se cadastrar de novo.\n\nSe não foi você, ignore este e-mail.`;
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0f172a">
        <h2 style="margin-bottom:4px">Olá, ${escaparHtml(nome)}!</h2>
        <p>Para ativar sua conta no <b>SimuLab</b>, confirme seu e-mail:</p>
        <p style="margin:28px 0">
          <a href="${escaparHtml(link)}" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Confirmar meu e-mail</a>
        </p>
        <p><b>O link vale por ${minutos} minutos.</b> Depois disso, o cadastro e os seus dados são apagados e será preciso se cadastrar de novo.</p>
        <p style="color:#64748b;font-size:13px">Se não foi você, ignore este e-mail.</p>
      </div>`;

    if (!this.transporte) {
      console.log(`[e-mail não enviado] Para: ${para} | ${assunto} | ${link}`);
      return;
    }
    await this.transporte.sendMail({ from: this.remetente, to: para, subject: assunto, text: texto, html });
  }
}
