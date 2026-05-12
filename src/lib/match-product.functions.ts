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
      return { match: null, message: "Apnar kono product e chobi nei. Age product add korun." };
    }

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");

    // Build catalog content blocks: each product as text label + image
    const content: any[] = [
      { type: "text", text: `You are a visual product matcher. The first image is the QUERY photo taken by a shopkeeper. The remaining images are the catalog. Identify which catalog product visually matches the query (same product/brand/packaging). Reply with ONLY the index number (0-based) of the best match, or -1 if no good match. No explanation.` },
      { type: "text", text: "QUERY image:" },
      { type: "image_url", image_url: { url: `data:${data.mimeType};base64,${data.imageBase64}` } },
      { type: "text", text: "CATALOG (each preceded by its index):" },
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
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content }],
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      if (res.status === 429) throw new Error("AI rate limit. Ektu por abar try korun.");
      if (res.status === 402) throw new Error("AI credit shesh. Workspace e add korun.");
      throw new Error(`AI error: ${txt.slice(0, 200)}`);
    }

    const json = await res.json();
    const reply = (json.choices?.[0]?.message?.content || "").trim();
    const m = reply.match(/-?\d+/);
    const idx = m ? parseInt(m[0], 10) : -1;

    if (idx < 0 || idx >= products.length) {
      return { match: null, message: "Mil khuje paoa jay ni. Hote pare ei product apnar list e nei." };
    }

    return { match: products[idx], message: null };
  });
