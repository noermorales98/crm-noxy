import { Block, type BlockIcon } from "@/src/components/ui";

interface WidgetCardProps {
  /** Icono del widget: el mismo que lo identifica en el panel de «Personalizar». */
  icon?: BlockIcon;
  title: string;
  href: string;
  children: React.ReactNode;
}

/** Widget de lista del dashboard: un Block con su enlace «Ver todo». */
export function WidgetCard({ icon, title, href, children }: WidgetCardProps) {
  return (
    <Block icon={icon} title={title} action={{ label: "Ver todo", href, context: `de ${title}` }} className="flex h-full flex-col overflow-hidden">
      <div className="min-h-0 flex-1">{children}</div>
    </Block>
  );
}
