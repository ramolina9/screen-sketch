import Canvas from "./Canvas";
import PropertiesPanel from "./PropertiesPanel";
import ToolRail from "./ToolRail";

/** Grilla del editor: columna de herramientas | lienzo | panel de propiedades.
 *  El lienzo vive solo en la celda central para que su clientWidth/Height ya
 *  descuente la columna y el panel (Canvas calcula el ajuste con eso). */
interface EditorLayoutProps {
  onCopyAllText: () => void;
}

export default function EditorLayout({ onCopyAllText }: EditorLayoutProps) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[auto_1fr_auto] gap-3 overflow-hidden p-3">
      <div className="self-start">
        <ToolRail />
      </div>
      <div className="min-h-0 min-w-0">
        <Canvas />
      </div>
      <div className="self-start">
        <PropertiesPanel onCopyAllText={onCopyAllText} />
      </div>
    </div>
  );
}
