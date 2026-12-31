export const TEXT_SIZES = ["normal", "large", "xlarge"];

export function textSize() {
  const saved = localStorage.getItem("textSize");
  return TEXT_SIZES.includes(saved) ? saved : "normal";
}

export function setTextSize(size) {
  localStorage.setItem("textSize", size);
  document.documentElement.dataset.text = size;
}

document.documentElement.dataset.text = textSize();
