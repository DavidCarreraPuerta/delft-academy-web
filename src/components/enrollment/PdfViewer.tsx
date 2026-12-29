import { useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ShieldAlert, Maximize, Minimize, Loader2, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { ResourceFeedback } from "@/components/ResourceFeedback";

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PdfViewerProps {
  /** Signed URL of the file. */
  url: string;
  onClose: () => void;
  /** Off for the admin and for files made for one student: feedback is about the shared materials. */
  asksFeedback?: boolean;
}

export const PdfViewer = ({ url, onClose, asksFeedback = true }: PdfViewerProps) => {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const toggleFullScreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const handleClose = () => {
    if (document.fullscreenElement) document.exitFullscreen();

    // Asks for feedback at most once a day
    const today = new Date().toISOString().split('T')[0];
    const lastVote = localStorage.getItem('lastFeedback_material');

    if (asksFeedback && lastVote !== today) {
      toast.custom(() => (
        <div className="bg-white border-2 border-slate-100 shadow-2xl rounded-[2rem] p-6 w-[350px] animate-in slide-in-from-right-5 duration-500">
          <ResourceFeedback
            resourceId={url.split('/').pop()?.split('?')[0] || "material"}
            programmeId="bsc-aerospace"
            category="material"
          />
        </div>
      ), { duration: 15000, position: 'bottom-right' });
    }

    onClose();
  };

  return (
    // Without margin, which the spacing of the page around it would otherwise add.
    <div ref={containerRef} className="fixed inset-0 !m-0 w-full h-full z-[999999] bg-[#1a1a1a] flex flex-col overflow-hidden">
      <div className="h-16 w-full bg-slate-900 flex items-center justify-between px-8 z-[1001] border-b border-white/5 shrink-0">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-orange-500 animate-pulse" />
            <span className="text-[10px] font-black text-white uppercase tracking-widest italic text-xs">Delft Secure Vault</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button onClick={toggleFullScreen} className="bg-slate-800 hover:bg-white hover:text-slate-900 text-white px-4 py-2 rounded-lg text-[9px] font-black uppercase flex items-center gap-2 transition-all">
            {isFullscreen ? <Minimize className="w-3 h-3" /> : <Maximize className="w-3 h-3" />} {isFullscreen ? "Exit" : "Fullscreen"}
          </button>
          <button
            onClick={handleClose}
            className="bg-orange-600 text-white px-6 py-2 rounded-lg font-black uppercase text-[9px] hover:bg-white hover:text-orange-600 transition-all shadow-md"
          >
            Close
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto bg-slate-800 p-4 scroll-smooth"
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-6 pb-20">
          <Document
            file={url}
            onLoadSuccess={({ numPages }) => setNumPages(numPages)}
            loading={
              <div className="flex flex-col items-center justify-center h-96 text-white gap-3">
                <Loader2 className="w-10 h-10 animate-spin text-orange-500" />
                <span className="text-[9px] font-black uppercase tracking-[0.2em]">Securing content...</span>
              </div>
            }
            error={
              <p role="alert" className="py-20 text-center text-base font-medium text-white">
                This file could not be loaded. Please close it and try again.
              </p>
            }
            className="flex flex-col gap-6"
          >
            {Array.from(new Array(numPages), (_, index) => (
              <div key={`page_${index + 1}`} className="relative shadow-2xl bg-white select-none">
                <Page
                  pageNumber={index + 1}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  width={Math.min(window.innerWidth * 0.95, 1000)}
                />
                <div className="absolute inset-0 pointer-events-none z-10 flex items-center justify-center overflow-hidden opacity-[0.04]">
                  <p className="text-[60px] md:text-[80px] font-black uppercase rotate-[-30deg] text-slate-900 text-center leading-none">
                    DELFT ENGINEERING <br/> ACADEMY
                  </p>
                </div>
              </div>
            ))}
          </Document>
          {numPages && (
            <div className="py-10 text-white/20 font-black uppercase text-[8px] tracking-[0.5em] flex items-center gap-2">
              <ChevronDown className="w-4 h-4 animate-bounce" /> Document End
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
