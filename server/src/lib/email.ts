export interface SendWorkspaceInviteEmailOptions {
  to: string;
  workspaceName: string;
  inviterName: string;
  inviteLink: string;
  role?: string;
  env?: any;
}

export interface SendEmailResult {
  success: boolean;
  delivered: boolean;
  inviteLink: string;
  error?: string;
}

/**
 * Sends a workspace invitation email natively via Cloudflare Email bindings (`env.EMAIL` or `env.SEND_EMAIL`).
 * Completely avoids external 3rd-party email APIs.
 *
 * If running in local dev or without an active Cloudflare Email binding, gracefully
 * logs the invite link to the console and returns the link for 1-click clipboard copying.
 */
export async function sendWorkspaceInviteEmail(
  options: SendWorkspaceInviteEmailOptions
): Promise<SendEmailResult> {
  const { to, workspaceName, inviterName, inviteLink, role = 'member', env } = options;

  // 1. Primary & exclusive method: Cloudflare Email Service binding (env.EMAIL or env.SEND_EMAIL)
  const cfEmailBinding = env?.EMAIL || env?.SEND_EMAIL;

  if (cfEmailBinding && typeof cfEmailBinding.send === 'function') {
    try {
      const fromEmail = env?.CF_EMAIL_FROM || 'invites@alinea.pt';
      const subject = `${inviterName} invited you to join ${workspaceName} on Alinea`;
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #0f172a; line-height: 1.5;">
          <h2 style="font-size: 20px; font-weight: 700; margin-bottom: 16px; color: #0f172a;">Join ${workspaceName} on Alinea</h2>
          <p style="font-size: 15px; margin-bottom: 16px; color: #334155;">
            <strong>${inviterName}</strong> has invited you to collaborate on the <strong>${workspaceName}</strong> workspace as a <strong>${role}</strong>.
          </p>
          <div style="margin: 28px 0;">
            <a href="${inviteLink}" style="background-color: #046c4e; color: #ffffff; padding: 12px 24px; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 8px; display: inline-block;">
              Accept Invitation
            </a>
          </div>
          <p style="font-size: 13px; color: #64748b; margin-bottom: 8px;">
            Or copy and paste this URL into your browser:
          </p>
          <p style="font-size: 13px; word-break: break-all; color: #046c4e; margin-bottom: 24px;">
            <a href="${inviteLink}" style="color: #046c4e; text-decoration: underline;">${inviteLink}</a>
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #94a3b8;">
            This invitation link will expire in 7 days. If you did not expect this invitation, you can ignore this email.
          </p>
        </div>
      `;
      const text = `${inviterName} has invited you to join ${workspaceName} as a ${role}.\n\nAccept your invitation: ${inviteLink}\n\nThis link expires in 7 days.`;

      await cfEmailBinding.send({
        from: fromEmail,
        to,
        subject,
        html,
        text,
      });

      return {
        success: true,
        delivered: true,
        inviteLink,
      };
    } catch (error: any) {
      console.warn(`[sendWorkspaceInviteEmail] Cloudflare Email delivery error:`, error?.message || error);
    }
  }

  // 2. Development & offline fallback: log generated invite link to console and return success
  console.log(
    `[sendWorkspaceInviteEmail Local Fallback] Cloudflare Email binding not bound in local environment.\n` +
      `  Recipient:   ${to}\n` +
      `  Workspace:   ${workspaceName}\n` +
      `  Inviter:     ${inviterName}\n` +
      `  Role:        ${role}\n` +
      `  Invite Link: ${inviteLink}`
  );

  return {
    success: true,
    delivered: false,
    inviteLink,
  };
}

export interface SendPaymentFailedEmailOptions {
  to: string;
  workspaceName: string;
  billingLink: string;
  env?: any;
}

export async function sendPaymentFailedEmail(
  options: SendPaymentFailedEmailOptions
): Promise<void> {
  const { to, workspaceName, billingLink, env } = options;
  const cfEmailBinding = env?.EMAIL || env?.SEND_EMAIL;

  const subject = `Action required: Recurring payment failed for ${workspaceName}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #0f172a; line-height: 1.5;">
      <h2 style="font-size: 20px; font-weight: 700; margin-bottom: 16px; color: #b91c1c;">Payment Failed</h2>
      <p style="font-size: 15px; margin-bottom: 16px; color: #334155;">
        We were unable to process the recurring subscription payment for your workspace <strong>${workspaceName}</strong>.
      </p>
      <p style="font-size: 15px; margin-bottom: 24px; color: #334155;">
        Your workspace has been temporarily reverted to the <strong>Free</strong> tier. You can update your payment method anytime in your workspace settings to restore Pro or Enterprise features.
      </p>
      <div style="margin: 28px 0;">
        <a href="${billingLink}" style="background-color: #046c4e; color: #ffffff; padding: 12px 24px; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 8px; display: inline-block;">
          Update Payment Details
        </a>
      </div>
      <p style="font-size: 13px; color: #64748b; margin-bottom: 8px;">
        Or visit this link directly:
      </p>
      <p style="font-size: 13px; word-break: break-all; color: #046c4e; margin-bottom: 24px;">
        <a href="${billingLink}" style="color: #046c4e; text-decoration: underline;">${billingLink}</a>
      </p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
      <p style="font-size: 12px; color: #94a3b8;">
        If you have questions, reply to this email or contact support.
      </p>
    </div>
  `;
  const text = `Action required: Recurring payment failed for ${workspaceName}\n\nWe were unable to process your recurring subscription payment. Your workspace has been temporarily reverted to the Free tier.\n\nUpdate your payment details: ${billingLink}`;

  if (cfEmailBinding && typeof cfEmailBinding.send === 'function') {
    try {
      const fromEmail = env?.CF_EMAIL_FROM || 'billing@alinea.pt';
      await cfEmailBinding.send({
        from: fromEmail,
        to,
        subject,
        html,
        text,
      });
      return;
    } catch (error: any) {
      console.warn(`[sendPaymentFailedEmail] Cloudflare Email delivery error:`, error?.message || error);
    }
  }

  console.log(`[sendPaymentFailedEmail Local Fallback] Recipient: ${to}, Workspace: ${workspaceName}, Link: ${billingLink}`);
}
