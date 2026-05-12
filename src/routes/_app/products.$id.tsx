import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Eye, EyeOff, Trash2, Package, ShoppingCart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SellDialog } from "@/components/SellDialog";

export const Route = createFileRoute("/_app/products/$id")({
  component: ProductDetail,
});

function ProductDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [showBuy, setShowBuy] = useState(false);

  const { data: product, isLoading } = useQuery({
    queryKey: ["product", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

  const onDelete = async () => {
    if (!confirm("Product mute felben?")) return;
    if (product?.image_path) {
      await supabase.storage.from("product-images").remove([product.image_path]);
    }
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Mute felechi"); navigate({ to: "/products" }); }
  };

  if (isLoading) return <p className="p-6 text-center text-muted-foreground">Loading...</p>;
  if (!product) return <p className="p-6 text-center">Khuje paoa jay ni</p>;

  return (
    <div className="px-4 pt-6 space-y-4">
      <header className="flex items-center justify-between">
        <Link to="/products"><Button size="icon" variant="ghost"><ArrowLeft className="h-5 w-5" /></Button></Link>
        <Button size="icon" variant="ghost" onClick={onDelete}>
          <Trash2 className="h-5 w-5 text-destructive" />
        </Button>
      </header>

      {product.image_url ? (
        <img src={product.image_url} alt={product.name} className="w-full aspect-square object-cover rounded-2xl shadow-card" />
      ) : (
        <div className="w-full aspect-square rounded-2xl bg-muted flex items-center justify-center">
          <Package className="h-16 w-16 text-muted-foreground" />
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        <p className="text-sm text-muted-foreground">Stock: {product.stock}</p>
      </div>

      <Card className="p-5 bg-gradient-primary text-primary-foreground border-0 shadow-glow">
        <p className="text-sm opacity-90">বিক্রয় মূল্য</p>
        <p className="text-4xl font-bold mt-1">৳ {Number(product.sell_rate).toFixed(2)}</p>
      </Card>

      <SellDialog
        product={{ id: product.id, name: product.name, buy_rate: Number(product.buy_rate), sell_rate: Number(product.sell_rate), stock: Number(product.stock) }}
        trigger={<Button className="w-full bg-gradient-primary h-12 text-base"><ShoppingCart className="h-5 w-5 mr-2" /> বিক্রি করুন</Button>}
      />

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Kena dam</p>
            <p className="text-2xl font-bold mt-1">
              {showBuy ? `৳ ${Number(product.buy_rate).toFixed(2)}` : "৳ ••••"}
            </p>
          </div>
          <Button size="icon" variant="outline" onClick={() => setShowBuy(!showBuy)}>
            {showBuy ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
        </div>
        {showBuy && (
          <p className="text-sm text-success mt-3">
            Munafa: ৳ {(Number(product.sell_rate) - Number(product.buy_rate)).toFixed(2)}
          </p>
        )}
      </Card>

      {product.note && (
        <Card className="p-4">
          <p className="text-xs text-muted-foreground mb-1">Mantobbo</p>
          <p className="text-sm">{product.note}</p>
        </Card>
      )}
    </div>
  );
}
