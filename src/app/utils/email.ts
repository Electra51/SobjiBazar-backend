import ejs from "ejs";
import nodemailer from "nodemailer";
import path from "path";
import { envVars } from "../config/env.js";

const smtpPort = Number(envVars.EMAIL_SENDER.SMTP_PORT);
const smtpHost = envVars.EMAIL_SENDER.SMTP_HOST.trim();
const smtpUser = envVars.EMAIL_SENDER.SMTP_USER.trim();
// Gmail app passwords are shown with spaces (e.g. "abcd efgh ijkl mnop").
// Nodemailer expects the 16-character value without spaces.
const smtpPass = smtpHost.toLowerCase().includes("gmail")
  ? envVars.EMAIL_SENDER.SMTP_PASS.replace(/\s+/g, "")
  : envVars.EMAIL_SENDER.SMTP_PASS;

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 15_000,
});

interface SendEmailOptions {
  to: string;
  subject: string;
  templateName: string;
  templateData: Record<string, unknown>;
  attachments?: {
    filename: string;
    content: Buffer | string;
    contentType: string;
  }[];
}

export const sendEmail = async ({
  subject,
  templateData,
  templateName,
  to,
  attachments,
}: SendEmailOptions) => {
  try {
    const templatePath = path.resolve(
      process.cwd(),
      `src/app/templates/${templateName}.ejs`,
    );

    //ejs file html render
    const html = await ejs.renderFile(templatePath, templateData);

    await transporter.sendMail({
      from: envVars.EMAIL_SENDER.SMTP_FROM,
      to: to,
      subject: subject,
      html: html,
      attachments: attachments?.map((attachment) => ({
        filename: attachment.filename,
        content: attachment.content,
        contentType: attachment.contentType,
      })),
    });
  } catch (error) {
    console.error(
      "Email Sending Error",
      error instanceof Error ? error.message : error,
    );
  }
};
