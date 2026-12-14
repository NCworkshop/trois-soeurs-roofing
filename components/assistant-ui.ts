import { withBasePath } from "@/lib/base-path";

export type UiCommand = {
  type: "navigate" | "fill" | "click" | "focus" | "open";
  path?: string;
  target?: string;
  value?: string;
};

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

export function applyAssistantUi(command: UiCommand, navigate: (path: string) => void): void {
  if (command.type === "open" && command.path) {
    window.location.assign(withBasePath(command.path));
    return;
  }

  if (command.type === "navigate" && command.path) {
    navigate(command.path);
    if (command.target) window.setTimeout(() => focusAssistantTarget(command.target as string), 600);
    return;
  }

  if (!command.target || !/^[a-zA-Z0-9.-]{1,80}$/.test(command.target) || command.target.includes("..")) return;

  const element = document.querySelector(`[data-assistant="${command.target}"]`);
  if (!(element instanceof HTMLElement)) return;

  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.classList.add("ring-2", "ring-copper");
  window.setTimeout(() => element.classList.remove("ring-2", "ring-copper"), 1800);

  if (
    (command.type === "fill" || command.type === "focus") &&
    (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)
  ) {
    if (command.type === "fill" && typeof command.value === "string") setNativeValue(element, command.value);
    element.focus();
  }

  if (command.type === "click") element.click();
}

function focusAssistantTarget(target: string) {
  if (!/^[a-zA-Z0-9.-]{1,80}$/.test(target) || target.includes("..")) return;
  const element = document.querySelector(`[data-assistant="${target}"]`);
  if (!(element instanceof HTMLElement)) return;
  element.scrollIntoView({ block: "center", behavior: "smooth" });
  element.classList.add("ring-2", "ring-copper");
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) element.focus();
}
