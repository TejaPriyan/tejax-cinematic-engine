"use client";

export function TransitionTriggerButton({ id, label = "Preview" }: { id: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent("tejax:preview-transition", { detail: id }));
        document.getElementById("tejax-live-studio")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }}
      className="border border-white/20 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-white/75 transition hover:border-[#FF3030] hover:bg-[#FF3030] hover:text-black"
    >
      {label} ↗
    </button>
  );
}
