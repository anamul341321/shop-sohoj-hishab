import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const Input = z.object({
  email: z.string().email().max(255),
  newPassword: z.string().min(6).max(72),
});

export const resetPasswordByEmail = createServerFn({ method: "POST" })
  .inputValidator((d) => Input.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Khuje ber kori user ke email diye (page by page)
    const targetEmail = data.email.trim().toLowerCase();
    let userId: string | null = null;
    for (let page = 1; page <= 20; page++) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      const hit = list.users.find((u) => (u.email ?? "").toLowerCase() === targetEmail);
      if (hit) { userId = hit.id; break; }
      if (list.users.length < 200) break;
    }
    if (!userId) throw new Error("এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি");

    const { error: upErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: data.newPassword,
    });
    if (upErr) throw new Error(upErr.message);
    return { ok: true };
  });
