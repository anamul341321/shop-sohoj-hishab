import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const Input = z.object({
  imageBase64: z.string().min(50),
  mimeType: z.string().default("image/jpeg"),
});

export const matchProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: products, error } = await supabase
      .from("products")
      .select("id,name,image_url,buy_rate,sell_rate,stock")
      .eq("user_id", userId)
      .not("image_url", "is", null)
      .limit(50);

    if (error) throw new Error(error.message);
    if (!products || products.length === 0) {
      return { match: null, message: "আপনার কোনো পণ্যে ছবি নেই। আগে পণ্য যোগ করুন।" };
    }

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");

    // Build catalog content blocks: each product as text label + image
    const content: any[] = [
      { type: "text", text: `You are a visual product matcher for a small shop. The FIRST image is the QUERY photo (may be blurry, tilted, partial, different angle/lighting, or only showing part of the package). The remaining images are the catalog. Match by brand name/logo, package color, product type, or any visible text — be LENIENT, prefer a probable match over -1. Only return -1 if nothing in catalog visually relates at all. Reply with ONLY the index number (0-based) of the best match, or -1. No explanation.` },
      { type: "text", text: "QUERY image:" },
      { type: "image_url", image_url: { url: `data:${data.mimeType};base64,${data.imageBase64}` } },
      { type: "text", text: "CATALOG:" },
    ];
    products.forEach((p, i) => {
      content.push({ type: "text", text: `Index ${i}: ${p.name}` });
      content.push({ type: "image_url", image_url: { url: p.image_url! } });
    });

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [{ role: "user", content }],
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      if (res.status === 429) throw new Error("AI সীমা শেষ। একটু পর আবার চেষ্টা করুন।");
      if (res.status === 402) throw new Error("AI ক্রেডিট শেষ। ওয়ার্কস্পেসে যোগ করুন।");
      throw new Error(`AI error: ${txt.slice(0, 200)}`);
    }

    const json = await res.json();
    const reply = (json.choices?.[0]?.message?.content || "").trim();
    const m = reply.match(/-?\d+/);
    const idx = m ? parseInt(m[0], 10) : -1;

    if (idx < 0 || idx >= products.length) {
      return { match: null, message: "মিল পাওয়া যায়নি। হতে পারে এই পণ্যটি আপনার তালিকায় নেই।" };
    }

    return { match: products[idx], message: null };
  });
