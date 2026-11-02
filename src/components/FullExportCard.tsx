import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { loadAllData, buildExcel, excelFileName, buildPdfHtml, downloadBlob } from "@/lib/full-export";

export function FullExportCard({ businessName }: { businessName?: string | null }) {
  const [busy, setBusy] = useState<null | "xlsx" | "pdf">(null);

  const onExcel = async () => {
    setBusy("xlsx");
    try {
      const data = await loadAllData();
      const blob = await buildExcel(data, businessName);
      downloadBlob(blob, excelFileName());
      toast.success("Excel ফাইল ডাউনলোড হয়েছে");
    } catch (e: any) {
      console.error(e);
      toast.error("ফাইল বানানো গেল না। একবার ইন্টারনেট দিয়ে অ্যাপ খুলে আবার চেষ্টা করুন।");
    } finally {
      setBusy(null);
    }
  };

  const onPdf = async () => {
    // Open the page right away (phones block pop-ups opened later).
    const w = window.open("", "_blank");
    if (!w) {
      toast.error("নতুন পাতা খোলা যায়নি — ব্রাউজারে পপ-আপ চালু করুন");
      return;
    }
    w.document.write('<p style="font-family:sans-serif;padding:24px">হিসাব তৈরি হচ্ছে…</p>');
    setBusy("pdf");
    try {
      const data = await loadAllData();
      w.document.open();
      w.document.write(buildPdfHtml(data, businessName));
      w.document.close();
    } catch (e: any) {
      console.error(e);
      w.close();
      toast.error("হিসাব আনা গেল না। একবার ইন্টারনেট দিয়ে অ্যাপ খুলে আবার চেষ্টা করুন।");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-4 shadow-soft">
      <div className="flex items-center gap-2 mb-1">
        <Download className="h-5 w-5 text-primary" />
        <p className="font-bold">পুরো হিসাব ডাউনলোড</p>
      </div>
      <p className="text-xs text-muted-foreground mb-3">বাকি, বিক্রি, বিকাশ-নগদ, কেনা, স্টক, ব্যালেন্স — সব এক ফাইলে। নেট ছাড়াও চলে।</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onExcel} disabled={!!busy}>
          {busy === "xlsx" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 mr-1" />}
          Excel
        </Button>
        <Button variant="outline" onClick={onPdf} disabled={!!busy}>
          {busy === "pdf" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <FileText className="h-4 w-4 mr-1" />}
          PDF
        </Button>
      </div>
    </Card>
  );
}
