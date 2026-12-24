import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
})

export const sendVerificationEmail = async (
  to: string,
  fullName: string,
  verifyUrl: string
): Promise<void> => {
  await transporter.sendMail({
    from: process.env.MAIL_FROM || `"Tours App" <${process.env.SMTP_USER}>`,
    to,
    subject: 'Xác thực tài khoản email',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6;">
        <p>Xin chào <b>${fullName}</b>,</p>
        <p>Vui lòng nhấn vào liên kết dưới đây để xác thực email (hiệu lực 1 giờ):</p>
        <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 18px;background:#0d6efd;color:#fff;text-decoration:none;border-radius:6px;">Xác thực email</a></p>
        <p style="font-size:13px;color:#555;">Hoặc copy link: ${verifyUrl}</p>
      </div>
    `
  })
}

export const sendResetPasswordEmail = async (
  to: string,
  fullName: string,
  resetUrl: string
): Promise<void> => {
  await transporter.sendMail({
    from: process.env.MAIL_FROM || `"Tours App" <${process.env.SMTP_USER}>`,
    to,
    subject: 'Đặt lại mật khẩu tài khoản',
    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6;">
        <p>Xin chào <b>${fullName}</b>,</p>
        <p>Bạn vừa yêu cầu đặt lại mật khẩu. Nhấn vào liên kết dưới đây (hiệu lực 15 phút):</p>
        <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0d6efd;color:#fff;text-decoration:none;border-radius:6px;">Đặt lại mật khẩu</a></p>
        <p style="font-size:13px;color:#555;">Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Link: ${resetUrl}</p>
      </div>
    `
  })
}