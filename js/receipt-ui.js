window.ShoppingApp = window.ShoppingApp || {};

window.ShoppingApp.ReceiptUI = class ReceiptUI {
  constructor({ receiptManager, categoryManager, showToast, showReceiptEditor, showSpendHistory }) {
    this.manager = receiptManager;
    this.categoryManager = categoryManager;
    this.showToast = showToast;
    this.showReceiptEditor = showReceiptEditor;
    this.showSpendHistory = showSpendHistory;
    this.quickSpendEditing = null;
    this.quickSpendSaving = false;
    this.quickSpendStoresReady = false;
    this.quickSpendOpenDate = "";
    this.currentItems = [];
    this.currentReceiptMeta = {};
    this.currentImportIndex = null;
    this.pendingImportCandidates = [];
    this.pendingInvalidCandidates = [];
    this.receiptFlowStage = 1;
    this.receiptPromptCopied = false;
    this.search = "";
    this.priceHistorySearch = "";
    this.isComposingPriceHistorySearch = false;
    this.selectedPriceHistoryProduct = "";
    this.priceHistorySuggestionNames = [];
    this.monthFilter = "";
    this.monthFilterInitialized = false;
    this.monthFilterUserSelected = false;
    this.elements = {};
  }

  async init() {
    this.cacheElements();
    this.bindEvents();
    await this.renderAll();
  }

  cacheElements() {
    const ids = ["quickSpendTitle", "quickSpendForm", "quickSpendStore", "quickSpendNewStoreLabel", "quickSpendNewStore", "quickSpendAmount", "quickSpendDate", "quickSpendSave", "quickSpendCancel", "quickSpendHistory", "quickSpendError", "quickSpendStatus", "monthlySpend", "monthlySpendLabel", "analysisPeriodLabel", "receiptFlowProgress", "receiptPasteNextLabel", "copyChatGptPromptButton", "chatGptReceiptJson", "pasteClipboardButton", "chatGptJsonFileInput", "jsonFileName", "importChatGptJsonButton", "chatGptImportError", "chatGptImportPreview", "chatGptImportPreviewSummary", "chatGptImportPreviewHelp", "chatGptImportCandidates", "saveAllImportedReceiptsButton", "confirmChatGptImportButton", "cancelChatGptPreviewButton", "manualReceiptButton", "receiptEditor", "receiptEditorTitle", "receiptReviewBadge", "receiptForm", "receiptId", "receiptStore", "receiptDate", "receiptSubtotal", "receiptDiscount", "receiptIncludedTax", "receiptTax", "receiptTotal", "addReceiptItemButton", "receiptItemsEditor", "receiptDifferenceWarning", "receiptNotes", "receiptRawText", "cancelReceiptButton", "saveReceiptButton", "receiptRecordCount", "dailySpend", "storeSpend", "categorySpend", "priceHistorySearch", "priceHistorySuggestions", "priceHistorySort", "priceHistory", "receiptSearch", "receiptMonthFilter", "receiptList"];
    ids.forEach((id) => { this.elements[id] = document.querySelector(`#${id}`); });
  }

  bindEvents() {
    this.elements.quickSpendDate.value = this.localDateKey(new Date());
    this.elements.quickSpendStore.addEventListener("change", () => {
      this.updateQuickSpendStoreInput();
      if (!this.elements.quickSpendNewStoreLabel.hidden) this.elements.quickSpendNewStore.focus();
    });
    this.elements.quickSpendForm.addEventListener("submit", (event) => this.saveQuickSpend(event));
    this.elements.quickSpendCancel.addEventListener("click", () => {
      this.resetQuickSpendEditor();
      this.elements.quickSpendStatus.textContent = "";
    });
    this.elements.quickSpendHistory.addEventListener("click", () => this.showSpendHistory?.());
    this.elements.copyChatGptPromptButton.addEventListener("click", () => this.copyChatGptPrompt());
    this.elements.chatGptReceiptJson.addEventListener("input", () => this.updateReceiptFlowFromInput());
    this.elements.pasteClipboardButton.addEventListener("click", () => this.pasteFromClipboard());
    this.elements.chatGptJsonFileInput.addEventListener("change", (event) => this.loadJsonFile(event));
    this.elements.importChatGptJsonButton.addEventListener("click", () => this.importChatGptJson());
    this.elements.chatGptImportCandidates.addEventListener("change", () => { this.elements.confirmChatGptImportButton.disabled = !this.getSelectedImportCandidate(); });
    this.elements.chatGptImportCandidates.addEventListener("click", (event) => this.handleImportCandidateAction(event));
    this.elements.saveAllImportedReceiptsButton.addEventListener("click", () => this.saveAllImportedReceipts());
    this.elements.confirmChatGptImportButton.addEventListener("click", () => this.confirmImportCandidate());
    this.elements.cancelChatGptPreviewButton.addEventListener("click", () => {
      this.clearImportPreview();
      this.setReceiptFlowStage(2);
    });
    this.elements.manualReceiptButton.addEventListener("click", () => {
      this.setReceiptFlowStage(3);
      this.openEditor(this.emptyReceipt());
    });
    this.elements.addReceiptItemButton.addEventListener("click", () => this.addItem());
    this.elements.receiptItemsEditor.addEventListener("input", (event) => this.updateItem(event));
    this.elements.receiptItemsEditor.addEventListener("change", (event) => this.updateItem(event));
    this.elements.receiptItemsEditor.addEventListener("click", (event) => this.removeItem(event));
    [this.elements.receiptSubtotal, this.elements.receiptDiscount, this.elements.receiptIncludedTax, this.elements.receiptTax, this.elements.receiptTotal].forEach((element) => element.addEventListener("input", () => this.renderDifference()));
    this.elements.receiptForm.addEventListener("submit", (event) => this.saveReceipt(event));
    this.elements.cancelReceiptButton.addEventListener("click", () => {
      const wasImportEdit = this.currentImportIndex !== null;
      this.closeEditor();
      if (wasImportEdit && this.pendingImportCandidates.length) this.renderPendingImportPreview();
    });
    this.elements.receiptSearch.addEventListener("input", (event) => { this.search = event.target.value.trim().toLocaleLowerCase("ja-JP"); this.renderReceiptList(); });
    this.elements.receiptMonthFilter.addEventListener("change", (event) => {
      this.monthFilter = event.target.value;
      this.monthFilterUserSelected = true;
      this.renderSummary();
      this.renderReceiptList();
    });
    this.elements.receiptList.addEventListener("click", (event) => this.handleReceiptAction(event));
    this.elements.priceHistorySearch.addEventListener("compositionstart", () => {
      this.isComposingPriceHistorySearch = true;
    });
    this.elements.priceHistorySearch.addEventListener("compositionend", (event) => {
      this.isComposingPriceHistorySearch = false;
      this.priceHistorySearch = event.target.value;
      this.selectedPriceHistoryProduct = "";
      this.renderPriceHistorySuggestions();
      this.renderPriceHistory();
    });
    this.elements.priceHistorySearch.addEventListener("input", (event) => {
      this.priceHistorySearch = event.target.value;
      if (this.isComposingPriceHistorySearch || event.isComposing) return;
      this.selectedPriceHistoryProduct = "";
      this.renderPriceHistorySuggestions();
      this.renderPriceHistory();
    });
    this.elements.priceHistorySearch.addEventListener("focus", () => this.renderPriceHistorySuggestions());
    this.elements.priceHistorySearch.addEventListener("blur", () => {
      window.setTimeout(() => this.hidePriceHistorySuggestions(), 150);
    });
    this.elements.priceHistorySuggestions.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-suggestion-index]")) event.preventDefault();
    });
    this.elements.priceHistorySuggestions.addEventListener("click", (event) => this.selectPriceHistorySuggestion(event));
    this.elements.priceHistorySort.addEventListener("change", () => this.renderPriceHistory());
    this.setReceiptFlowStage(1);
  }

  setReceiptFlowStage(stage) {
    this.receiptFlowStage = Math.max(1, Math.min(3, Number(stage) || 1));
    this.elements.receiptFlowProgress.dataset.currentStep = String(this.receiptFlowStage);
    this.elements.receiptFlowProgress.querySelectorAll("[data-flow-indicator]").forEach((indicator) => {
      const step = Number(indicator.dataset.flowIndicator);
      indicator.classList.toggle("is-current", step === this.receiptFlowStage);
      indicator.classList.toggle("is-complete", step < this.receiptFlowStage);
      const marker = indicator.querySelector("b");
      if (marker) marker.textContent = step < this.receiptFlowStage ? "✓" : `${["", "①", "②", "③"][step]}`;
    });
    this.updateReceiptFlowFromInput(false);
  }

  updateReceiptFlowFromInput(allowStageChange = true) {
    const hasText = Boolean(this.elements.chatGptReceiptJson.value.trim());
    if (allowStageChange && hasText && this.receiptFlowStage < 3 && this.receiptFlowStage !== 2) {
      this.setReceiptFlowStage(2);
      return;
    }
    this.elements.importChatGptJsonButton.disabled = !hasText;
    this.elements.copyChatGptPromptButton.classList.toggle("is-next", this.receiptFlowStage === 1);
    this.elements.copyChatGptPromptButton.classList.toggle("primary-button", this.receiptFlowStage === 1);
    this.elements.copyChatGptPromptButton.classList.toggle("secondary-button", this.receiptFlowStage !== 1);
    const pasteIsNext = this.receiptFlowStage === 2 && !hasText;
    this.elements.pasteClipboardButton.classList.toggle("is-next", pasteIsNext);
    this.elements.pasteClipboardButton.classList.toggle("primary-button", pasteIsNext);
    this.elements.pasteClipboardButton.classList.toggle("secondary-button", !pasteIsNext);
    const confirmIsNext = this.receiptFlowStage === 2 && hasText;
    this.elements.importChatGptJsonButton.classList.toggle("is-next", confirmIsNext);
    this.elements.importChatGptJsonButton.classList.toggle("primary-button", confirmIsNext);
    this.elements.importChatGptJsonButton.classList.toggle("secondary-button", !confirmIsNext);
    this.elements.receiptPasteNextLabel.textContent = hasText ? "次はこれ" : "ChatGPTから戻ったら次はこれ";
  }

  emptyReceipt() {
    return { storeName: "", purchasedAt: new Date().toISOString(), items: [], discount: 0, tax: 0, includedTax: 0, subtotal: null, deposit: null, total: 0, notes: "", rawText: "", source: "manual", needsReview: false };
  }

  async copyChatGptPrompt() {
    const prompt = this.manager.getChatGptPrompt();
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const helper = document.createElement("textarea");
      helper.value = prompt;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.select();
      const copied = document.execCommand("copy");
      helper.remove();
      if (!copied) throw new Error("コピーできませんでした");
    }
    this.receiptPromptCopied = true;
    this.setReceiptFlowStage(2);
    this.showToast("ChatGPT用の解析指示をコピーしました");
  }

  async importChatGptJson() {
    this.clearImportError();
    this.clearImportPreview();
    try {
      const analysis = await this.manager.analyzeChatGptInput(this.elements.chatGptReceiptJson.value);
      this.renderImportPreview(analysis);
      if (!analysis.invalidCandidates?.length) this.elements.chatGptReceiptJson.value = "";
      this.setReceiptFlowStage(3);
    } catch (error) {
      this.showImportError(error);
    }
  }

  async pasteFromClipboard() {
    this.clearImportError();
    try {
      if (!navigator.clipboard?.readText) throw new Error("クリップボードAPIを利用できません。");
      const text = await navigator.clipboard.readText();
      if (!text) throw new Error("クリップボードに貼り付けられる文字がありません。");
      this.elements.chatGptReceiptJson.value = text;
      this.setReceiptFlowStage(2);
      this.elements.chatGptReceiptJson.focus();
      this.showToast("クリップボードから貼り付けました");
    } catch {
      const error = new Error("クリップボードを直接読み取れませんでした。入力欄を長押しして「ペースト」を選んでください。入力済みの内容は保持されています。");
      error.code = "CLIPBOARD_UNAVAILABLE";
      this.showImportError(error);
      this.elements.chatGptReceiptJson.focus();
    }
  }

  async loadJsonFile(event) {
    this.clearImportError();
    this.clearImportPreview();
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 500000) {
        const error = new Error("JSONファイルは50万バイト以内にしてください。");
        error.code = "NUMBER_OUT_OF_RANGE";
        throw error;
      }
      const bytes = await file.arrayBuffer();
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      this.elements.chatGptReceiptJson.value = text;
      this.setReceiptFlowStage(2);
      this.elements.jsonFileName.textContent = `選択中: ${file.name}`;
      this.elements.jsonFileName.hidden = false;
      await this.importChatGptJson();
    } catch (error) {
      if (!error.code) {
        error.code = "JSON_SYNTAX";
        error.message = "UTF-8のJSONファイルを読み込めませんでした。";
      }
      this.showImportError(error);
    } finally {
      event.target.value = "";
    }
  }

  renderImportPreview(analysis) {
    this.pendingImportCandidates = analysis.candidates.map((candidate) => ({ ...candidate, excluded: false, saved: false }));
    this.pendingInvalidCandidates = analysis.invalidCandidates || [];
    this.renderPendingImportPreview();
  }

  renderPendingImportPreview() {
    const active = this.pendingImportCandidates.filter((candidate) => !candidate.excluded && !candidate.saved);
    const validCount = this.pendingImportCandidates.length;
    const invalidCount = this.pendingInvalidCandidates?.length || 0;
    this.elements.chatGptImportPreviewSummary.textContent = `${validCount}件`;
    this.elements.chatGptImportPreviewHelp.textContent = invalidCount
      ? `${validCount}件を読み込みました。読み込めなかった${invalidCount}件は、入力欄の内容を修正して再読み込みできます。`
      : `${validCount}件のレシートを読み込みました。内容を編集・個別保存・除外できます。`;
    const validHtml = this.pendingImportCandidates.map((candidate, index) => {
      const receipt = candidate.receipt;
      const date = receipt.purchasedAt ? this.formatDate(receipt.purchasedAt) : "日時不明";
      const total = receipt.total === null ? "合計不明" : `¥${this.formatMoney(receipt.total)}`;
      const itemNames = receipt.items.slice(0, 3).map((item) => this.escapeHtml(item.name || "商品名不明")).join("、");
      const status = candidate.saved ? "保存済み" : (candidate.excluded ? "除外中" : (receipt.needsReview ? "要確認" : "保存できます"));
      return `<article class="json-candidate-card batch-receipt-card${candidate.excluded ? " is-excluded" : ""}${candidate.saved ? " is-saved" : ""}"><label><input type="radio" name="receiptJsonCandidate" value="${index}" ${validCount === 1 && !candidate.saved ? "checked" : ""} ${candidate.saved ? "disabled" : ""}><span><strong>${this.escapeHtml(receipt.storeName || "店舗名不明")}</strong><small>${date}・${receipt.items.length}商品・${total}</small><small>${itemNames}${receipt.items.length > 3 ? "…" : ""}</small></span></label><span class="batch-receipt-status">${status}</span><div class="batch-receipt-actions"><button class="small-button" type="button" data-action="edit-import" data-index="${index}" ${candidate.saved ? "disabled" : ""}>編集</button><button class="small-button" type="button" data-action="save-import" data-index="${index}" ${candidate.saved || candidate.excluded ? "disabled" : ""}>個別保存</button><button class="small-button${candidate.excluded ? "" : " danger"}" type="button" data-action="toggle-import" data-index="${index}" ${candidate.saved ? "disabled" : ""}>${candidate.excluded ? "戻す" : "除外"}</button></div></article>`;
    }).join("");
    const invalidHtml = (this.pendingInvalidCandidates || []).map((candidate) => `<article class="json-candidate-card batch-receipt-card is-invalid"><span><strong>${candidate.entryIndex + 1}件目を読み込めませんでした</strong><small>${this.escapeHtml(candidate.message || candidate.code || "形式を確認してください")}</small></span><span class="batch-receipt-status">要修正</span></article>`).join("");
    this.elements.chatGptImportCandidates.innerHTML = validHtml + invalidHtml;
    this.elements.confirmChatGptImportButton.disabled = !this.getSelectedImportCandidate();
    this.elements.saveAllImportedReceiptsButton.disabled = active.length === 0;
    const isBatch = this.pendingImportCandidates.length > 1;
    this.elements.saveAllImportedReceiptsButton.textContent = isBatch ? "③ すべて保存" : "③ この内容で保存";
    this.elements.chatGptImportPreview.hidden = false;
    this.elements.chatGptImportPreview.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  getSelectedImportCandidate() {
    const selected = this.elements.chatGptImportCandidates.querySelector("input[name='receiptJsonCandidate']:checked");
    const candidate = selected ? this.pendingImportCandidates[Number(selected.value)] : null;
    return candidate && !candidate.saved ? candidate : null;
  }

  confirmImportCandidate() {
    const candidate = this.getSelectedImportCandidate();
    if (!candidate) {
      const error = new Error("使用するレシートJSONを選択してください。");
      error.code = "AMBIGUOUS_JSON";
      this.showImportError(error);
      return;
    }
    const index = this.pendingImportCandidates.indexOf(candidate);
    this.openEditor(candidate.receipt, index);
    this.showToast("このレシートだけ編集できます");
  }

  async handleImportCandidateAction(event) {
    const button = event.target.closest("[data-action][data-index]");
    if (!button) return;
    const index = Number(button.dataset.index);
    const candidate = this.pendingImportCandidates[index];
    if (!candidate || candidate.saved) return;
    if (button.dataset.action === "edit-import") this.openEditor(candidate.receipt, index);
    if (button.dataset.action === "toggle-import") {
      candidate.excluded = !candidate.excluded;
      this.renderPendingImportPreview();
    }
    if (button.dataset.action === "save-import") await this.savePendingCandidate(index);
  }

  async savePendingCandidate(index, { refresh = true } = {}) {
    const candidate = this.pendingImportCandidates[index];
    if (!candidate || candidate.excluded || candidate.saved) return null;
    const result = await this.manager.save(candidate.receipt);
    candidate.receipt = result.receipt;
    candidate.saved = true;
    if (refresh) {
      await this.renderAll();
      const remaining = this.pendingImportCandidates.some((item) => !item.excluded && !item.saved);
      if (remaining) this.renderPendingImportPreview();
      else this.finishImportFlow();
      this.showToast("レシートを1件保存しました");
    }
    return result;
  }

  async saveAllImportedReceipts() {
    const indexes = this.pendingImportCandidates.map((candidate, index) => ({ candidate, index })).filter(({ candidate }) => !candidate.excluded && !candidate.saved).map(({ index }) => index);
    if (!indexes.length) return;
    this.elements.saveAllImportedReceiptsButton.disabled = true;
    const duplicates = [];
    for (const index of indexes) {
      const result = await this.savePendingCandidate(index, { refresh: false });
      if (result?.duplicate) duplicates.push(result);
    }
    await this.renderAll();
    if (duplicates.length) alert(`${duplicates.length}件に、同じレシートの可能性があります。保存済みのレシート履歴を確認してください。`);
    this.finishImportFlow();
    this.showToast(`${indexes.length}件のレシートを保存しました`);
  }

  finishImportFlow() {
    this.closeEditor();
    this.clearImportPreview();
    this.elements.chatGptReceiptJson.value = "";
    this.receiptPromptCopied = false;
    this.setReceiptFlowStage(1);
  }

  clearImportPreview() {
    this.pendingImportCandidates = [];
    this.pendingInvalidCandidates = [];
    this.elements.chatGptImportPreview.hidden = true;
    this.elements.chatGptImportCandidates.innerHTML = "";
    this.elements.confirmChatGptImportButton.disabled = true;
    this.elements.saveAllImportedReceiptsButton.disabled = true;
  }

  clearImportError() {
    this.elements.chatGptImportError.hidden = true;
    this.elements.chatGptImportError.textContent = "";
    delete this.elements.chatGptImportError.dataset.errorCode;
  }

  showImportError(error) {
    const code = error.code || "JSON_SYNTAX";
    const messages = {
      JSON_NOT_FOUND: "解析結果が見つかりません。ChatGPTの回答を入力欄に貼り付けてから、もう一度お試しください。",
      JSON_SYNTAX: error.message?.includes("ファイル")
        ? "ファイルを読み込めませんでした。UTF-8形式の解析結果ファイルを選び直すか、内容を入力欄へ貼り付けてください。"
        : "解析結果の形式が正しくありません。ChatGPTの回答を最初からコピーし直して、入力欄へ貼り付けてください。",
      REQUIRED_FIELD_MISSING: "レシートの情報が足りません。解析指示をもう一度コピーし、ChatGPTで解析し直してください。",
      TYPE_MISMATCH: "読み取れない項目があります。解析指示をもう一度コピーし、ChatGPTで解析し直してください。",
      INVALID_CATEGORY: "カテゴリー名を読み取れません。解析指示をもう一度コピーし、ChatGPTで解析し直してください。",
      NUMBER_OUT_OF_RANGE: "入力内容が大きすぎるか、金額・数量を読み取れません。内容を確認してから、もう一度お試しください。",
      SCHEMA_MISMATCH: "このアプリ用の解析結果ではありません。アプリの「解析指示をコピー」からやり直してください。",
      AMBIGUOUS_JSON: "解析結果が複数あります。使用するレシートを1つ選んでください。",
      CLIPBOARD_UNAVAILABLE: "クリップボードを直接読み取れませんでした。入力欄を長押しして「ペースト」を選んでください。入力済みの内容は消えません。",
    };
    this.elements.chatGptImportError.dataset.errorCode = code;
    this.elements.chatGptImportError.textContent = messages[code] || "解析結果を読み込めませんでした。入力内容を確認して、もう一度お試しください。";
    this.elements.chatGptImportError.hidden = false;
  }

  openEditor(receipt, importIndex = null) {
    this.currentImportIndex = Number.isInteger(importIndex) ? importIndex : null;
    if (this.currentImportIndex !== null) this.elements.chatGptImportPreview.hidden = true;
    this.elements.receiptId.value = receipt.id || "";
    this.elements.receiptEditorTitle.textContent = this.currentImportIndex !== null ? `取り込みレシート ${this.currentImportIndex + 1}件目を編集` : (receipt.id ? "レシートを編集" : "レシート内容の確認");
    this.elements.saveReceiptButton.textContent = this.currentImportIndex !== null ? "変更を反映して戻る" : (receipt.id ? "保存" : "③ この内容で保存");
    this.elements.receiptStore.value = receipt.storeName || "";
    this.elements.receiptDate.value = this.toLocalDateTime(receipt.purchasedAt);
    this.elements.receiptSubtotal.value = this.inputNumber(receipt.subtotal);
    this.elements.receiptDiscount.value = this.inputNumber(receipt.discount);
    this.elements.receiptIncludedTax.value = this.inputNumber(receipt.includedTax);
    this.elements.receiptTax.value = this.inputNumber(receipt.tax);
    this.elements.receiptTotal.value = this.inputNumber(receipt.total);
    this.elements.receiptNotes.value = receipt.notes || "";
    this.elements.receiptRawText.textContent = receipt.rawText || "手入力のため解析元JSONはありません。";
    this.elements.receiptReviewBadge.hidden = !receipt.needsReview;
    this.currentReceiptMeta = {
      includedTax: Number(receipt.includedTax) || 0,
      subtotal: this.numberOrNull(receipt.subtotal),
      deposit: this.numberOrNull(receipt.deposit),
      source: receipt.source || "manual",
    };
    this.currentItems = (receipt.items || []).map((item) => ({ ...item }));
    if (this.currentItems.length === 0) this.addItem(false);
    this.renderItemEditor();
    this.renderDifference();
    this.elements.receiptEditor.hidden = false;
    this.elements.receiptEditor.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  closeEditor() {
    this.elements.receiptEditor.hidden = true;
    this.currentItems = [];
    this.currentReceiptMeta = {};
    this.currentImportIndex = null;
    this.elements.saveReceiptButton.textContent = "保存";
  }

  addItem(render = true) {
    this.currentItems.push({ id: this.manager.createId(), rawName: "", name: "", quantity: 1, unitPrice: 0, amount: 0, categoryId: this.categoryManager.getFallback().id, uncertain: false });
    if (render) this.renderItemEditor();
  }

  renderItemEditor() {
    const categories = this.categoryManager.getAll();
    this.elements.receiptItemsEditor.innerHTML = this.currentItems.map((item, index) => `
      <div class="receipt-item-editor" data-index="${index}">
        <label class="receipt-item-name">商品名<input data-field="name" type="text" value="${this.escapeHtml(item.name)}" required></label>
        <label>数量<input data-field="quantity" type="number" min="0.01" step="0.01" value="${this.inputNumber(item.quantity)}"></label>
        <label>単価<input data-field="unitPrice" type="number" min="0" step="1" value="${this.inputNumber(item.unitPrice)}"></label>
        <label>金額<input data-field="amount" type="number" min="0" step="1" value="${this.inputNumber(item.amount)}"></label>
        <label class="receipt-item-category">カテゴリ<select data-field="categoryId">${categories.map((category) => `<option value="${category.id}" ${category.id === Number(item.categoryId) ? "selected" : ""}>${this.escapeHtml(category.name)}</option>`).join("")}</select></label>
        <label class="uncertain-toggle"><input data-field="uncertain" type="checkbox" ${item.uncertain ? "checked" : ""}>要確認</label>
        <button class="small-button danger" type="button" data-action="remove-receipt-item">削除</button>
      </div>`).join("");
    this.renderDifference();
  }

  updateItem(event) {
    const row = event.target.closest("[data-index]");
    if (!row) return;
    const item = this.currentItems[Number(row.dataset.index)];
    const field = event.target.dataset.field;
    if (!item || !field) return;
    if (field === "uncertain") item[field] = event.target.checked;
    else if (field === "categoryId") item[field] = Number(event.target.value);
    else if (["quantity", "unitPrice", "amount"].includes(field)) item[field] = this.numberOrNull(event.target.value);
    else item[field] = event.target.value;
    if ((field === "quantity" || field === "unitPrice") && item.quantity !== null && item.unitPrice !== null) {
      item.amount = Math.round(item.quantity * item.unitPrice);
      row.querySelector("[data-field='amount']").value = item.amount;
    }
    this.renderDifference();
  }

  removeItem(event) {
    const button = event.target.closest("[data-action='remove-receipt-item']");
    if (!button) return;
    const index = Number(button.closest("[data-index]").dataset.index);
    this.currentItems.splice(index, 1);
    if (this.currentItems.length === 0) this.addItem(false);
    this.renderItemEditor();
  }

  renderDifference() {
    const amounts = this.currentItems.map((item) => this.numberOrNull(item.amount));
    const hasAllAmounts = amounts.every((value) => value !== null);
    const itemTotal = hasAllAmounts ? amounts.reduce((sum, value) => sum + value, 0) : null;
    const discount = this.numberOrNull(this.elements.receiptDiscount.value) ?? 0;
    const subtotal = this.numberOrNull(this.elements.receiptSubtotal.value);
    const externalTax = this.numberOrNull(this.elements.receiptTax.value) ?? 0;
    const total = this.numberOrNull(this.elements.receiptTotal.value);
    const messages = [];
    if (itemTotal === null) messages.push("金額が未入力の商品があるため、商品明細の検算は完了していません。");
    if (itemTotal !== null && subtotal !== null) {
      const matchesBeforeDiscount = Math.abs(itemTotal - subtotal) < 1;
      const matchesAfterDiscount = Math.abs(itemTotal - discount - subtotal) < 1;
      if (!matchesBeforeDiscount && !matchesAfterDiscount) {
        const differences = [subtotal - itemTotal, subtotal - (itemTotal - discount)];
        const closestDifference = differences.reduce((closest, value) => Math.abs(value) < Math.abs(closest) ? value : closest);
        messages.push(`商品明細・値引きと小計の差額は ¥${this.formatMoney(closestDifference)} です。`);
      }
    }
    if (total === null) messages.push("支払合計が未入力のため、合計の検算は完了していません。");
    else {
      const candidates = subtotal === null ? (itemTotal === null ? [] : [itemTotal - discount + externalTax]) : [subtotal + externalTax, subtotal - discount + externalTax];
      if (!candidates.length) messages.push("小計または商品金額が未入力のため、合計の検算は完了していません。");
      else if (!candidates.some((value) => Math.abs(value - total) < 1)) {
        const closest = candidates.reduce((current, value) => Math.abs(total - value) < Math.abs(total - current) ? value : current);
        messages.push(`計算額 ¥${this.formatMoney(closest)} とレシート記載の支払合計 ¥${this.formatMoney(total)} の差額は ¥${this.formatMoney(total - closest)} です。内税は加算していません。`);
      }
    }
    this.elements.receiptDifferenceWarning.hidden = messages.length === 0;
    this.elements.receiptDifferenceWarning.textContent = `${messages.join(" ")} 確認後、そのまま保存できます。`;
  }

  async saveReceipt(event) {
    event.preventDefault();
    const existingId = this.elements.receiptId.value;
    const existing = existingId ? await this.manager.db.getReceipt(existingId) : null;
    const editedReceipt = {
      ...existing,
      ...this.currentReceiptMeta,
      id: existingId || undefined,
      storeName: this.elements.receiptStore.value,
      purchasedAt: new Date(this.elements.receiptDate.value).toISOString(),
      items: this.currentItems,
      subtotal: this.numberOrNull(this.elements.receiptSubtotal.value),
      discount: this.elements.receiptDiscount.value,
      includedTax: this.numberOrNull(this.elements.receiptIncludedTax.value),
      tax: this.elements.receiptTax.value,
      total: this.elements.receiptTotal.value,
      notes: this.elements.receiptNotes.value,
      needsReview: this.currentItems.some((item) => item.uncertain),
    };
    if (this.currentImportIndex !== null) {
      const index = this.currentImportIndex;
      const candidate = this.pendingImportCandidates[index];
      if (candidate && !candidate.saved) candidate.receipt = { ...editedReceipt, rawText: candidate.receipt.rawText };
      this.closeEditor();
      this.renderPendingImportPreview();
      this.showToast("編集内容を反映しました");
      return;
    }
    const result = await this.manager.save(editedReceipt);
    if (!existingId) {
      this.monthFilter = this.localMonthKey(result.receipt.purchasedAt);
      this.monthFilterInitialized = true;
      this.monthFilterUserSelected = true;
    }
    this.closeEditor();
    await this.renderAll();
    if (result.duplicate) alert(`同じレシートの可能性があります。\n${result.duplicate.storeName} / ${this.formatDate(result.duplicate.purchasedAt)} / ¥${this.formatMoney(result.duplicate.total)}\n両方とも保存されています。不要な方を削除してください。`);
    this.showToast("レシートを保存しました");
    if (!existingId) this.finishImportFlow();
  }

  renderQuickSpendStores(preferred = this.elements.quickSpendStore.value) {
    const other = "__quick-spend-new-store__";
    const shops = new Map();
    const recent = this.receipts.slice().sort((a, b) => this.receiptSavedAt(b) - this.receiptSavedAt(a));
    for (const name of [...recent.map((entry) => entry.storeName), "ベルク", preferred]) {
      if (typeof name !== "string" || !name.trim() || name === other || name === "店舗不明") continue;
      const label = name.trim();
      const key = label.normalize("NFKC").toLocaleLowerCase("ja-JP");
      if (!shops.has(key)) shops.set(key, label);
    }
    const options = [...shops.values()];
    const select = this.elements.quickSpendStore;
    select.replaceChildren(new Option("お店を選ぶ", ""));
    for (const name of options) select.add(new Option(name, name));
    select.add(new Option("＋ 新しいお店", other));
    const match = preferred && shops.get(preferred.normalize("NFKC").toLocaleLowerCase("ja-JP"));
    const latest = recent.find((entry) => entry.source === "quick-spend");
    select.value = preferred === other ? other : (match || (!this.quickSpendStoresReady && latest ? latest.storeName : ""));
    this.quickSpendStoresReady = true;
    this.updateQuickSpendStoreInput();
  }

  updateQuickSpendStoreInput() {
    const isNew = this.elements.quickSpendStore.value === "__quick-spend-new-store__";
    this.elements.quickSpendNewStoreLabel.hidden = !isNew;
    this.elements.quickSpendNewStore.required = isNew;
  }

  openQuickSpendEditor(receipt) {
    this.showReceiptEditor?.();
    this.quickSpendEditing = receipt;
    this.renderQuickSpendStores(receipt.storeName);
    this.elements.quickSpendDate.value = this.localDateKey(receipt.purchasedAt);
    this.elements.quickSpendAmount.value = String(receipt.total);
    this.elements.quickSpendTitle.textContent = "支出を編集";
    this.elements.quickSpendSave.textContent = "変更を保存";
    this.elements.quickSpendCancel.hidden = false;
    this.elements.quickSpendError.hidden = true;
    this.elements.quickSpendStatus.textContent = "";
    this.elements.quickSpendAmount.focus();
  }

  resetQuickSpendEditor(preferred = this.elements.quickSpendStore.value) {
    this.quickSpendEditing = null;
    this.renderQuickSpendStores(preferred);
    this.elements.quickSpendNewStore.value = "";
    this.elements.quickSpendAmount.value = "";
    this.elements.quickSpendDate.value = this.localDateKey(new Date());
    this.elements.quickSpendTitle.textContent = "支出を記録";
    this.elements.quickSpendSave.textContent = "支出を保存";
    this.elements.quickSpendCancel.hidden = true;
    this.elements.quickSpendError.hidden = true;
  }

  async saveQuickSpend(event) {
    event.preventDefault();
    if (this.quickSpendSaving) return;
    const e = this.elements;
    e.quickSpendStatus.textContent = "";
    e.quickSpendError.hidden = true;
    const selection = e.quickSpendStore.value;
    const name = (selection === "__quick-spend-new-store__" ? e.quickSpendNewStore.value : selection).trim();
    const rawAmount = e.quickSpendAmount.value.normalize("NFKC").trim();
    const total = Number(rawAmount.replaceAll(",", ""));
    const date = e.quickSpendDate.value;
    const error = (message) => { e.quickSpendError.textContent = message; e.quickSpendError.hidden = false; };
    if (!name || name.length > 80 || name === "__quick-spend-new-store__") { error("お店を選ぶか、店名を80文字以内で入力してください。"); return; }
    if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(rawAmount) || !Number.isSafeInteger(total) || total < 1 || total > 999999999) {
      error("支払った合計を1〜999,999,999円の整数で入力してください。");
      e.quickSpendAmount.focus();
      return;
    }
    const now = new Date();
    const dated = new Date(date + "T12:00:00");
    if (!date || Number.isNaN(dated.getTime()) || this.localDateKey(dated) !== date) { error("日付を確認してください。"); return; }
    const editing = this.quickSpendEditing;
    const purchasedAt = editing && this.localDateKey(editing.purchasedAt) === date
      ? editing.purchasedAt : (date === this.localDateKey(now) ? now : dated).toISOString();
    this.quickSpendSaving = true;
    for (const control of e.quickSpendForm.elements) control.disabled = true;
    try {
      await this.manager.save({ ...editing, storeName: name, total, purchasedAt, source: "quick-spend", items: [] });
    } catch (exception) {
      console.error("Quick spending save failed", exception);
      error("保存できませんでした。入力は残っています。もう一度お試しください。");
      return;
    } finally {
      this.quickSpendSaving = false;
      for (const control of e.quickSpendForm.elements) control.disabled = false;
    }
    this.monthFilter = this.localMonthKey(purchasedAt);
    this.monthFilterInitialized = true;
    this.monthFilterUserSelected = true;
    this.search = "";
    e.receiptSearch.value = "";
    this.quickSpendOpenDate = date;
    this.resetQuickSpendEditor(name);
    e.quickSpendStatus.textContent = name + " · ¥" + this.formatMoney(total) + (editing ? " に変更しました" : " を記録しました");
    this.showToast(editing ? "支出を変更しました" : "支出を保存しました");
    await this.renderAll().catch((exception) => console.error("Saved spending display refresh failed", exception));
  }

  async handleReceiptAction(event) {
    const row = event.target.closest("[data-receipt-id]");
    if (!row) return;
    const id = row.dataset.receiptId;
    if (event.target.closest("[data-action='edit-receipt']")) {
      const receipt = await this.manager.db.getReceipt(id);
      if (receipt?.source === "quick-spend") this.openQuickSpendEditor(receipt);
      else if (receipt) {
        this.showReceiptEditor?.();
        this.openEditor(receipt);
      }
    }
    if (event.target.closest("[data-action='delete-receipt']")) {
      if (!confirm("このレシート記録を削除しますか？買い物リストや購入履歴には影響しません。")) return;
      await this.manager.db.deleteReceipt(id);
      await this.renderAll();
      this.showToast("レシートを削除しました");
    }
  }

  async renderAll() {
    this.receipts = await this.manager.getAll();
    this.renderQuickSpendStores();
    this.renderMonthOptions();
    this.renderSummary();
    this.renderReceiptList();
    this.renderPriceHistory();
  }

  renderMonthOptions() {
    const months = [...new Set(this.receipts.map((receipt) => this.localMonthKey(receipt.purchasedAt)))].sort().reverse();
    const currentMonth = this.localMonthKey();
    let selectedMonth = this.monthFilterInitialized ? this.monthFilter : "";
    if (!this.monthFilterUserSelected && selectedMonth === "all" && months.length) selectedMonth = "";
    if (selectedMonth !== "all" && !months.includes(selectedMonth)) {
      selectedMonth = months.includes(currentMonth) ? currentMonth : (months[0] || "all");
    }
    this.elements.receiptMonthFilter.innerHTML = `<option value="all">すべて</option>${months.map((month) => `<option value="${month}">${this.escapeHtml(this.formatMonthLabel(month))}</option>`).join("")}`;
    this.elements.receiptMonthFilter.value = selectedMonth;
    this.monthFilter = selectedMonth;
    this.monthFilterInitialized = true;
  }

  renderSummary() {
    const receipts = this.receiptsForSelectedMonth();
    const latestReceipt = receipts.slice().sort((a, b) => this.receiptSavedAt(b) - this.receiptSavedAt(a))[0];
    const breakdownReceipts = latestReceipt ? [latestReceipt] : [];
    const allMonths = this.monthFilter === "all";
    const periodLabel = allMonths ? "すべての期間" : this.formatMonthLabel(this.monthFilter);
    this.elements.monthlySpendLabel.textContent = allMonths ? "すべての支出" : "選択月の支出";
    this.elements.monthlySpend.textContent = `¥${this.formatMoney(receipts.reduce((sum, receipt) => sum + receipt.total, 0))}`;
    this.elements.monthlySpend.closest(".monthly-spend-card")?.setAttribute("aria-label", `${periodLabel}の支出`);
    this.elements.analysisPeriodLabel.textContent = `${periodLabel}・直近の支出1件`;
    this.elements.receiptRecordCount.textContent = `${breakdownReceipts.length}件`;
    this.renderGroupedSummary(this.elements.dailySpend, breakdownReceipts, (receipt) => this.localDateKey(receipt.purchasedAt).slice(5).replace("-", "/"));
    this.renderGroupedSummary(this.elements.storeSpend, breakdownReceipts, (receipt) => receipt.storeName || "店舗不明");
    const categoryTotals = new Map();
    breakdownReceipts.flatMap((receipt) => receipt.items).forEach((item) => {
      const label = this.categoryManager.findById(item.categoryId)?.name || "未分類";
      const key = this.normalizeSummaryKey(label);
      const current = categoryTotals.get(key) || { label, amount: 0 };
      current.amount += Number(item.amount) || 0;
      categoryTotals.set(key, current);
    });
    const categoryRows = [...categoryTotals.values()];
    this.elements.categorySpend.innerHTML = this.summaryRows(categoryRows);
  }

  receiptSavedAt(receipt) {
    const value = Date.parse(receipt.updatedAt || receipt.createdAt || receipt.purchasedAt || "");
    return Number.isFinite(value) ? value : 0;
  }

  renderGroupedSummary(element, receipts, keyOf) {
    const totals = new Map();
    receipts.forEach((receipt) => {
      const label = String(keyOf(receipt) || "不明").trim() || "不明";
      const key = this.normalizeSummaryKey(label);
      const current = totals.get(key) || { label, amount: 0 };
      current.amount += Number(receipt.total) || 0;
      totals.set(key, current);
    });
    element.innerHTML = this.summaryRows([...totals.values()]);
  }

  summaryRows(rows) {
    if (!rows.length) return `<p class="empty-inline">データなし</p>`;
    return rows.sort((a, b) => b.amount - a.amount).slice(0, 8).map((row) => `<div><span>${this.escapeHtml(row.label)}</span><strong>¥${this.formatMoney(row.amount)}</strong></div>`).join("");
  }

  renderReceiptList() {
    const filtered = (this.receipts || []).filter((receipt) => {
      const searchable = `${receipt.storeName} ${receipt.items.map((item) => item.name).join(" ")}`.toLocaleLowerCase("ja-JP");
      return searchable.includes(this.search) && (this.monthFilter === "all" || this.localMonthKey(receipt.purchasedAt) === this.monthFilter);
    });
    if (!filtered.length) { this.elements.receiptList.innerHTML = `<p class="empty-message">支出記録はありません。</p>`; return; }
    const groups = new Map();
    filtered.forEach((receipt) => {
      const dateKey = this.localDateKey(receipt.purchasedAt);
      if (!groups.has(dateKey)) groups.set(dateKey, []);
      groups.get(dateKey).push(receipt);
    });
    this.elements.receiptList.innerHTML = [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, receipts]) => {
        const dailyTotal = receipts.reduce((sum, receipt) => sum + receipt.total, 0);
        return `
          <details class="history-day receipt-day"${dateKey === this.quickSpendOpenDate ? " open" : ""}>
            <summary>
              <span><strong>${this.formatDateHeader(dateKey)}</strong><small>${receipts.length}件・合計 ¥${this.formatMoney(dailyTotal)}</small></span>
              <span class="chevron" aria-hidden="true">⌄</span>
            </summary>
            <div class="history-day-body">
              ${receipts.map((receipt) => this.createReceiptHistoryHtml(receipt)).join("")}
            </div>
          </details>`;
      })
      .join("");
  }

  createReceiptHistoryHtml(receipt) {
    return `
      <details class="receipt-history-entry" data-receipt-id="${this.escapeHtml(receipt.id)}">
        <summary>
          <span><strong>${this.escapeHtml(receipt.storeName)}</strong><small>${receipt.source === "quick-spend" ? "合計のみ" : `${this.formatTime(receipt.purchasedAt)}・${receipt.items.length}商品${receipt.needsReview ? "・要確認" : ""}`}</small></span>
          <strong>¥${this.formatMoney(receipt.total)}</strong>
        </summary>
        <div class="receipt-history-body">
          <div class="receipt-history-items">
            ${receipt.items.map((item) => `<div><span>${this.escapeHtml(item.name)} ×${item.quantity ?? "要確認"}</span><strong>${item.amount === null || item.amount === undefined ? "要確認" : `¥${this.formatMoney(item.amount)}`}</strong></div>`).join("") || `<p class="empty-inline">商品明細なし</p>`}
          </div>
          <div class="receipt-record-actions"><button class="small-button" type="button" data-action="edit-receipt">編集</button><button class="small-button danger" type="button" data-action="delete-receipt">削除</button></div>
        </div>
      </details>`;
  }

  renderPriceHistory() {
    const selectedName = this.selectedPriceHistoryProduct;
    if (!selectedName) { this.elements.priceHistory.innerHTML = `<p class="empty-inline">候補から商品を選ぶと価格推移を表示します。</p>`; return; }
    const points = (this.receipts || []).flatMap((receipt) => receipt.items
      .filter((item) => item.name === selectedName)
      .map((item) => ({ name: item.name, date: receipt.purchasedAt, store: receipt.storeName, price: item.unitPrice ?? (item.amount !== null && item.quantity ? item.amount / item.quantity : null) }))
      .filter((point) => Number.isFinite(point.price)));
    if (!points.length) { this.elements.priceHistory.innerHTML = `<p class="empty-inline">一致する価格履歴はありません。</p>`; return; }
    const chronological = points.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
    const names = [...new Set(points.map((point) => point.name))];
    const sameProduct = names.length === 1;
    const previous = sameProduct ? chronological.at(-2) : null;
    const latest = sameProduct ? chronological.at(-1) : null;
    const change = previous && latest ? latest.price - previous.price : null;
    const comparison = !sameProduct ? `${names.length}商品の価格履歴` : change === null ? "比較データなし" : change === 0 ? "前回と同じ" : `${change > 0 ? "値上がり" : "値下がり"} ¥${this.formatMoney(Math.abs(change))}`;
    const sort = this.elements.priceHistorySort.value;
    points.sort((a, b) => sort === "date-asc" ? new Date(a.date) - new Date(b.date) : sort === "price-desc" ? b.price - a.price : sort === "price-asc" ? a.price - b.price : new Date(b.date) - new Date(a.date));
    this.elements.priceHistory.innerHTML = `<p class="price-comparison">${comparison}</p>${points.map((point) => `<div><span>${sameProduct ? "" : `${this.escapeHtml(point.name)}・`}${this.formatDate(point.date)} ${this.escapeHtml(point.store)}</span><strong>¥${this.formatMoney(point.price)}</strong></div>`).join("")}`;
  }

  renderPriceHistorySuggestions() {
    if (this.isComposingPriceHistorySearch) return;
    const query = this.normalizeProductSearchText(this.elements.priceHistorySearch.value);
    if (!query) {
      this.hidePriceHistorySuggestions();
      return;
    }
    this.priceHistorySuggestionNames = [...new Set((this.receipts || []).flatMap((receipt) => receipt.items.map((item) => item.name)))]
      .filter((name) => this.normalizeProductSearchText(name).includes(query))
      .sort((a, b) => a.localeCompare(b, "ja"))
      .slice(0, 20);
    this.elements.priceHistorySuggestions.innerHTML = this.priceHistorySuggestionNames.length
      ? this.priceHistorySuggestionNames.map((name, index) => `<button type="button" role="option" data-suggestion-index="${index}">${this.escapeHtml(name)}</button>`).join("")
      : `<p class="empty-inline">一致する商品はありません。</p>`;
    this.elements.priceHistorySuggestions.hidden = false;
    this.elements.priceHistorySearch.setAttribute("aria-expanded", "true");
  }

  hidePriceHistorySuggestions() {
    this.elements.priceHistorySuggestions.hidden = true;
    this.elements.priceHistorySearch.setAttribute("aria-expanded", "false");
  }

  selectPriceHistorySuggestion(event) {
    const button = event.target.closest("[data-suggestion-index]");
    if (!button) return;
    const name = this.priceHistorySuggestionNames[Number(button.dataset.suggestionIndex)];
    if (!name) return;
    this.selectedPriceHistoryProduct = name;
    this.priceHistorySearch = name;
    this.elements.priceHistorySearch.value = name;
    this.renderPriceHistory();
    this.elements.priceHistorySearch.focus({ preventScroll: true });
    this.elements.priceHistorySearch.setSelectionRange(name.length, name.length);
    this.hidePriceHistorySuggestions();
  }

  normalizeProductSearchText(value) {
    return String(value || "")
      .normalize("NFKC")
      .toLocaleLowerCase("ja-JP")
      .replace(/[\u3041-\u3096]/g, (character) => String.fromCharCode(character.charCodeAt(0) + 0x60))
      .replace(/\s+/g, " ")
      .trim();
  }

  async exportData() {
    return { receipts: await this.manager.getAll(), mappings: await this.manager.db.getAllMappings() };
  }

  async importData(data) {
    await this.manager.db.replaceAll({ receipts: Array.isArray(data?.receipts) ? data.receipts : [], mappings: Array.isArray(data?.mappings) ? data.mappings : [] });
    await this.renderAll();
  }

  toLocalDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  inputNumber(value) { return value === null || value === undefined || value === "" ? "" : String(value); }
  numberOrNull(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }

  localDateKey(value) {
    const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
    const get = (type) => parts.find((part) => part.type === type)?.value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  localMonthKey(value = new Date()) {
    return this.localDateKey(value).slice(0, 7);
  }

  receiptsForSelectedMonth() {
    const receipts = this.receipts || [];
    return this.monthFilter === "all"
      ? receipts
      : receipts.filter((receipt) => this.localMonthKey(receipt.purchasedAt) === this.monthFilter);
  }

  formatMonthLabel(monthKey) {
    const [year, month] = String(monthKey || "").split("-");
    if (!year || !month) return "月不明";
    return `${Number(year)}年${Number(month)}月`;
  }

  normalizeSummaryKey(value) {
    return String(value || "").normalize("NFKC").toLocaleLowerCase("ja-JP").replace(/\s+/g, " ").trim();
  }

  formatDateHeader(dateKey) { return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "short" }).format(new Date(`${dateKey}T00:00:00`)); }
  formatTime(value) { return new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
  formatDate(value) { return new Intl.DateTimeFormat("ja-JP", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value)); }
  formatMoney(value) { return new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 0 }).format(Number(value) || 0); }
  escapeHtml(value) { return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;"); }
};
