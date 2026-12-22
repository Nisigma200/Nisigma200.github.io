document.documentElement.classList.add("js");

const START_YEAR = 2026;

// ハンドルのおおよその半径（px）。トラッククリックとみなす許容範囲の判定に使う
const SLIDER_HANDLE_RADIUS = 20;

/**
 * レンジインプットのクリック位置がハンドル上かどうかを判定する。
 * portfolio-reason.js からも使うため window に公開する（common.js が先に読み込まれる前提）。
 */
window.isClickOnHandle = (rangeInput, clientX) => {
    const rect = rangeInput.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const min = parseFloat(rangeInput.min) || 0;
    const max = parseFloat(rangeInput.max) || 100;
    const val = parseFloat(rangeInput.value) || 0;
    const handleX = rect.width * ((val - min) / (max - min));
    return Math.abs(clickX - handleX) <= SLIDER_HANDLE_RADIUS;
};

const pageTopButton = document.querySelector("#page-top");
pageTopButton?.addEventListener("click", () => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
});

// ページトップボタンはスクロールしたときだけ表示する
const togglePageTopButton = () => {
    pageTopButton?.classList.toggle("is-visible", window.scrollY > 300);
};
window.addEventListener("scroll", togglePageTopButton, { passive: true });
togglePageTopButton();

const currentYear = new Date().getFullYear();
if (currentYear > START_YEAR) {
    const displayTargetElement = document.getElementById("copyright-year");
    if (displayTargetElement) {
        displayTargetElement.textContent = " - " + currentYear;
    }
}

function initToc() {
    const tocContainer = document.getElementById("toc");
    if (!tocContainer) {
        return;
    }

    const headings = document.querySelectorAll("h2, h3");
    if (headings.length === 0) {
        return;
    }

    const ul = document.createElement("ul");
    headings.forEach((heading, index) => {
        if (!heading.id) {
            heading.id = "heading-" + index;
        }
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = "#" + heading.id;
        a.textContent = heading.textContent;
        li.classList.add("toc-" + heading.tagName.toLowerCase());
        li.appendChild(a);
        ul.appendChild(li);
    });
    tocContainer.appendChild(ul);
}

function initLightbox() {
    const targetImages = document.querySelectorAll(".img-frame img:not(.shodo-slider-img)");
    const shodoSliders = document.querySelectorAll(".shodo-slider-container");
    if (targetImages.length === 0 && shodoSliders.length === 0) {
        return;
    }

    // 見た目は common.css の .lightbox-overlay / .lightbox-overlay-img で定義する
    const overlayElement = document.createElement("div");
    overlayElement.className = "lightbox-overlay";
    const overlayImage = document.createElement("img");
    overlayImage.className = "lightbox-overlay-img";
    overlayElement.appendChild(overlayImage);
    document.body.appendChild(overlayElement);

    const openLightbox = (src) => {
        overlayImage.src = src;
        overlayElement.classList.add("is-open");
    };

    targetImages.forEach((imgElement) => {
        imgElement.addEventListener("click", (e) => {
            e.stopPropagation();
            openLightbox(imgElement.src);
        });
    });

    shodoSliders.forEach((container) => {
        // ベース画像（下レイヤーの作品画像）
        const baseImageTarget = container.querySelector(".shodo-base-picture img") || container.querySelector(".shodo-slider-img");
        const rangeInput = container.querySelector(".shodo-slider-range");
        if (!rangeInput) {
            return;
        }
        // ハンドル以外（トラック部分）のクリックではベース画像を全画面表示する
        rangeInput.addEventListener("click", (e) => {
            if (!window.isClickOnHandle(rangeInput, e.clientX)) {
                e.stopPropagation();
                if (baseImageTarget) {
                    openLightbox(baseImageTarget.src);
                }
            }
        });
    });

    overlayElement.addEventListener("click", () => {
        overlayElement.classList.remove("is-open");
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initToc();
    initLightbox();
});
