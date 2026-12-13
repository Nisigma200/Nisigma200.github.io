document.addEventListener("DOMContentLoaded", () => {
    const tagDialogBtn = document.getElementById("tag-dialog-btn");
    const tagDialog = document.getElementById("tag-dialog");
    const tagDialogOptions = document.getElementById("tag-dialog-options");
    const closeTagDialogBtn = document.getElementById("close-tag-dialog");
    const currentTagLabel = document.getElementById("current-tag-label");

    const sortDialogBtn = document.getElementById("sort-dialog-btn");
    const sortDialog = document.getElementById("sort-dialog");
    const closeSortDialogBtn = document.getElementById("close-sort-dialog");
    const currentSortLabel = document.getElementById("current-sort-label");

    const filterButtons = document.querySelectorAll("#filter-buttons .filter-btn");
    const cards = Array.from(document.querySelectorAll(".card-grid .card-blog-a"));
    const cardGrid = document.querySelector(".card-grid");

    // カテゴリはフィルタボタンの data-target から取得する（ボタンがない場合のフォールバック）
    const domCategories = [...new Set(Array.from(filterButtons, (btn) => btn.dataset.target).filter(Boolean))];
    const categoryValues = domCategories.length > 0
        ? domCategories
        : ["all", "dev", "design", "management", "calligraphy"];

    const getTagName = (el) => el.getAttribute("data-tag") || el.textContent.trim();

    // 絞り込みのたびに DOM を読み直さないよう、カードごとのカテゴリ・タグを初期化時に保持する
    const cardData = new Map(cards.map((card) => [card, {
        categories: card.dataset.tags ? card.dataset.tags.split(",") : [],
        tags: Array.from(card.querySelectorAll(".card-tags .tag-label"), getTagName),
    }]));

    const urlParams = new URLSearchParams(window.location.search);
    const initialCategory = urlParams.get("category");
    const initialTag = urlParams.get("tag");

    let currentFilter = initialCategory && categoryValues.includes(initialCategory.toLowerCase()) ? initialCategory : "all";
    let currentTag = initialTag || "";
    let currentSort = "desc"; // desc: 新しい順, asc: 古い順

    // 条件に一致するボタンだけに active を付ける
    const syncActive = (buttons, isActive) => {
        buttons.forEach((btn) => btn.classList.toggle("active", isActive(btn)));
    };

    if (currentFilter !== "all") {
        syncActive(filterButtons, (btn) => btn.dataset.target === currentFilter);
    }

    // タグダイアログの選択肢を生成する（カテゴリ名はタグとして扱わない）
    if (tagDialogOptions) {
        const allTags = new Set();
        cards.forEach((card) => {
            cardData.get(card).tags.forEach((tagName) => {
                if (tagName && !categoryValues.includes(tagName.toLowerCase())) {
                    allTags.add(tagName);
                }
            });
        });

        allTags.forEach((tag) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "tag-option-btn";
            btn.classList.toggle("active", tag === currentTag);
            btn.dataset.value = tag;
            btn.textContent = tag;
            tagDialogOptions.appendChild(btn);
        });

        if (currentTag && currentTagLabel) {
            currentTagLabel.textContent = currentTag;
        }
    }

    const tagOptionBtns = document.querySelectorAll(".tag-option-btn");
    const sortOptionBtns = document.querySelectorAll(".sort-option-btn");

    function updateURLParams() {
        const params = new URLSearchParams();
        if (currentFilter && currentFilter !== "all") {
            params.set("category", currentFilter);
        }
        if (currentTag) {
            params.set("tag", currentTag);
        }
        const queryString = params.toString();
        const newUrl = queryString ? `${window.location.pathname}?${queryString}` : window.location.pathname;
        window.history.replaceState(null, "", newUrl);
    }

    // 起動ボタンで開閉を切り替え、開くときはもう一方のダイアログを閉じる
    const setupDialog = (btn, dialog, closeBtn, otherDialog) => {
        if (btn && dialog) {
            btn.addEventListener("click", () => {
                if (otherDialog?.open) {
                    otherDialog.close();
                }
                if (dialog.open) {
                    dialog.close();
                } else {
                    dialog.show();
                }
            });
        }
        if (closeBtn && dialog) {
            closeBtn.addEventListener("click", () => dialog.close());
        }
    };
    setupDialog(tagDialogBtn, tagDialog, closeTagDialogBtn, sortDialog);
    setupDialog(sortDialogBtn, sortDialog, closeSortDialogBtn, tagDialog);

    // ダイアログ外のクリックで閉じる
    document.addEventListener("click", (e) => {
        if (tagDialog?.open && !tagDialog.contains(e.target) && !tagDialogBtn?.contains(e.target)) {
            tagDialog.close();
        }
        if (sortDialog?.open && !sortDialog.contains(e.target) && !sortDialogBtn?.contains(e.target)) {
            sortDialog.close();
        }
    });

    // 絞り込み・並び替えでカードが詰まるときの移動を滑らかにする（FLIPアニメーション）
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let flipCleanupTimer = null;

    const clearFlipStyles = () => {
        if (flipCleanupTimer !== null) {
            clearTimeout(flipCleanupTimer);
            flipCleanupTimer = null;
        }
        cards.forEach((card) => {
            card.style.transform = "";
            card.style.transition = "";
            card.style.zIndex = "";
        });
    };

    function updateDisplay(animate = true) {
        const shouldAnimate = animate && !prefersReducedMotion.matches;
        // 前回のアニメーション途中なら打ち切り、現在のレイアウト位置を移動前として測る
        if (shouldAnimate) {
            clearFlipStyles();
        }
        const firstRects = shouldAnimate
            ? new Map(cards
                .filter((card) => !card.classList.contains("is-hidden"))
                .map((card) => [card, card.getBoundingClientRect()]))
            : null;

        cards.forEach((card) => {
            const { categories, tags } = cardData.get(card);
            const matchFilter = currentFilter === "all" || categories.includes(currentFilter);
            const matchTag = currentTag === "" || tags.includes(currentTag);
            const visible = matchFilter && matchTag;
            card.classList.toggle("is-hidden", !visible);
            card.classList.toggle("is-visible", visible);
        });

        // 表示中のカードだけを日付で並び替え、DOM の順序に反映する
        const visibleCards = cards.filter((card) => !card.classList.contains("is-hidden"));
        visibleCards.sort((a, b) => {
            const dateA = new Date(a.dataset.date);
            const dateB = new Date(b.dataset.date);
            return currentSort === "asc" ? dateA - dateB : dateB - dateA;
        });
        visibleCards.forEach((card) => cardGrid.appendChild(card));

        if (firstRects) {
            // 移動前後とも表示されているカードだけ、位置の差分をtransformで戻してからアニメーションする
            const movingCards = [];
            visibleCards.forEach((card) => {
                const first = firstRects.get(card);
                if (!first) {
                    return;
                }
                const last = card.getBoundingClientRect();
                const dx = first.left - last.left;
                const dy = first.top - last.top;
                if (dx !== 0 || dy !== 0) {
                    movingCards.push({ card, dx, dy });
                }
            });

            movingCards.forEach(({ card, dx, dy }) => {
                card.style.transition = "none";
                card.style.transform = `translate(${dx}px, ${dy}px)`;
                card.style.zIndex = "1";
            });

            if (movingCards.length > 0) {
                // 戻した位置を確定させてから、本来の位置へtransitionで移動させる
                void cardGrid.offsetWidth;
                movingCards.forEach(({ card }) => {
                    card.style.transition = "transform 0.45s cubic-bezier(.22, 1, .36, 1)";
                    card.style.transform = "";
                });
                flipCleanupTimer = setTimeout(clearFlipStyles, 500);
            }
        }

        updateURLParams();
    }

    filterButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(filterButtons, (b) => b === btn);
            currentFilter = btn.dataset.target;
            updateDisplay();
        });
    });

    tagOptionBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(tagOptionBtns, (b) => b === btn);
            currentTag = btn.dataset.value;
            if (currentTagLabel) {
                currentTagLabel.textContent = currentTag === "" ? "すべてのタグ" : currentTag;
            }
            tagDialog?.close();
            updateDisplay();
        });
    });

    sortOptionBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            syncActive(sortOptionBtns, (b) => b === btn);
            currentSort = btn.dataset.value;
            if (currentSortLabel) {
                currentSortLabel.textContent = currentSort === "asc" ? "古い順" : "新しい順";
            }
            sortDialog?.close();
            updateDisplay();
        });
    });

    // カード内のカテゴリ・タグの直接クリック
    document.addEventListener("click", (e) => {
        const clickableFilter = e.target.closest(".card-filters .clickable-tag");
        const clickableTag = e.target.closest(".card-tags .clickable-tag");

        if (clickableFilter) {
            e.preventDefault();
            e.stopPropagation();
            const filterValue = getTagName(clickableFilter);
            currentFilter = filterValue;
            syncActive(filterButtons, (btn) => btn.dataset.target === filterValue);
            updateDisplay();
        } else if (clickableTag) {
            e.preventDefault();
            e.stopPropagation();
            const tagValue = getTagName(clickableTag);
            // カテゴリ名はタグとして扱わない
            if (categoryValues.includes(tagValue.toLowerCase())) {
                return;
            }
            currentTag = tagValue;
            syncActive(tagOptionBtns, (btn) => btn.dataset.value === tagValue);
            if (currentTagLabel) {
                currentTagLabel.textContent = tagValue;
            }
            updateDisplay();
        }
    });

    // 初期表示はアニメーションなしで反映する
    updateDisplay(false);
});
