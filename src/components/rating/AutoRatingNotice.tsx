import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface AutoRatingNoticeProps {
  variant?: "default" | "compact";
  className?: string;
}

export default function AutoRatingNotice({ variant = "default", className = "" }: AutoRatingNoticeProps) {
  if (variant === "compact") {
    return (
      <div className={`flex items-start gap-2 text-sm text-muted-foreground ${className}`}>
        <Info className="h-4 w-4 mt-0.5 shrink-0" />
        <p>
          温馨提示：任务完成后24小时内未评价，系统将自动给予5星好评
        </p>
      </div>
    );
  }

  return (
    <Alert className={className}>
      <Info className="h-4 w-4" />
      <AlertDescription>
        <div className="space-y-2">
          <p className="font-medium">自动评价规则</p>
          <p className="text-sm">
            为了保证平台信用体系的正常运行，任务完成后24小时内如果双方未完成评价，系统将自动给予5星好评。
          </p>
          <p className="text-sm text-muted-foreground">
            建议您及时完成评价，真实的评价有助于建立更好的信用体系。
          </p>
        </div>
      </AlertDescription>
    </Alert>
  );
}
