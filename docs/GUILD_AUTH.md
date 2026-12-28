# Guild Account email setup

In the Supabase project that sends Liftlings mail through Brevo, enable **Confirm email** and set the email OTP length to **6 digits**. In **Authentication → Email Templates**, replace the bodies for **Confirm sign up**, **Reset password**, and **Change email address** with code-only templates. Use the `{{ .Token }}` variable. Remove confirmation URLs and any clickable verification buttons so mail scanners have no verification link to consume.

Suggested template bodies:

| Template | HTML body |
| --- | --- |
| Confirm sign up | `<p>Your Liftlings Guild signup code is <strong>{{ .Token }}</strong>.</p><p>Enter the code in Liftlings to verify your email.</p>` |
| Reset password | `<p>Your Liftlings recovery code is <strong>{{ .Token }}</strong>.</p><p>Enter the code in Liftlings to set a new password.</p>` |
| Change email address | `<p>Your Liftlings email change code is <strong>{{ .Token }}</strong>.</p><p>Enter this code in Liftlings when it asks you to confirm the address that received this email.</p>` |

With **Secure email change** enabled, Supabase sends a separate code to each address. Liftlings starts with the new address and asks for the current address if confirmation is still pending.

The app uses the existing `cloud_saves` owner policies and `updated_at` trigger from [the schema](../supabase/schema.sql).
