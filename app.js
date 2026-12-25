(() => {
  "use strict";

  const cfg = window.FINDIT_CONFIG || {};
  const BUCKET = "lost-found-images"; // Existing bucket created earlier in this project
  const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
  const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const $ = (selector) => document.querySelector(selector);
  const today = () => new Date().toISOString().slice(0, 10);

  const configured = cfg.SUPABASE_URL &&
    cfg.SUPABASE_KEY &&
    !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
    !cfg.SUPABASE_KEY.includes("YOUR-PUBLISHABLE");
  const supabase = configured
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;

  let items = [];
  let isAdmin = false;
  let busy = false;
  let realtimeChannel = null;
  const signedUrlCache = new Map();

  function esc(value = "") {
    return String(value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
  }

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    window.setTimeout(() => el.classList.remove("show"), 3000);
  }

  function formatDate(value) {
    return value ? String(value).replaceAll("-", ". ") : "날짜 미상";
  }

  function iconFor(category) {
    return ({
      "전자기기":"🎧", "의류":"🧥", "필기구":"✏️",
      "가방·지갑":"🎒", "도서":"📚", "기타":"📦"
    })[category] || "📦";
  }

  function mapRow(row, photo = "") {
    return {
      id: row.id,
      type: row.type,
      name: row.title,
      category: row.category || "기타",
      date: row.report_date || "",
      place: row.location || "",
      storage: row.storage_location || "",
      description: row.description || "",
      photo,
      imagePath: row.image_path || null,
      status: row.status,
      returned: row.status === "returned",
      createdAt: row.created_at
    };
  }

  async function getPhotoUrl(path) {
    if (!path) return "";
    const cached = signedUrlCache.get(path);
    if (cached && cached.expires > Date.now()) return cached.url;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 1800);
    if (error) {
      console.warn("사진 URL 생성 실패:", error.message);
      return "";
    }
    signedUrlCache.set(path, { url: data.signedUrl, expires: Date.now() + 25 * 60 * 1000 });
    return data.signedUrl;
  }

  async function loadItems() {
    if (!supabase) {
      $("#itemGrid").innerHTML = "";
      $("#emptyState").hidden = false;
      $("#emptyState h3").textContent = "Supabase 설정이 필요합니다.";
      $("#emptyState p").textContent = "config.js에 Project URL과 Publishable key를 입력해 주세요.";
      return;
    }

    const { data, error } = await supabase
      .from("reports")
      .select("id,type,title,description,category,location,storage_location,report_date,image_path,status,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      toast("게시물을 불러오지 못했습니다. Supabase SQL과 RLS 설정을 확인하세요.");
      return;
    }

    const visibleRows = (data || []).filter(row =>
      isAdmin || ["approved", "returned"].includes(row.status)
    );
    items = await Promise.all(visibleRows.map(async row =>
      mapRow(row, await getPhotoUrl(row.image_path))
    ));
    render();
  }

  function render() {
    const q = ($("#searchInput")?.value || "").trim().toLowerCase();
    const type = $("#typeFilter").value;
    const category = $("#categoryFilter").value;
    const status = $("#statusFilter").value;

    const filtered = items.filter(item =>
      (type === "all" || item.type === type) &&
      (category === "all" || item.category === category) &&
      (status === "all" ||
        (status === "active" && !item.returned) ||
        (status === "returned" && item.returned)) &&
      [item.name, item.place, item.storage, item.description, item.category].join(" ").toLowerCase().includes(q)
    );

    $("#itemGrid").innerHTML = filtered.map(item => `
      <article class="item-card" data-id="${esc(item.id)}" tabindex="0" role="button" aria-label="${esc(item.name)} 상세 보기">
        <div class="item-photo">${item.photo
          ? `<img src="${esc(item.photo)}" alt="${esc(item.name)}">`
          : `<span class="photo-placeholder">${iconFor(item.category)}</span>`}</div>
        <div class="item-info">
          <div class="item-top">
            <span class="pill ${item.type === "lost" ? "lost" : ""}">${item.type === "found" ? "습득물" : "분실 신고"}</span>
            ${item.returned ? '<span class="pill returned">반환 완료</span>' : ""}
          </div>
          <h3>${esc(item.name)}</h3>
          <p>📍 ${esc(item.place)} · ${esc(item.category)}</p>
          ${item.type === "found" ? `<p>📦 보관: ${esc(item.storage || "미기재")}</p>` : ""}
          <div class="item-date">${formatDate(item.date)}</div>
        </div>
      </article>`).join("");

    $("#emptyState").hidden = filtered.length > 0;
    $("#resultCount").textContent = `${filtered.length}개의 게시물`;
    $("#totalCount").textContent = items.length;
    $("#foundCount").textContent = items.filter(x => x.type === "found" && !x.returned).length;
    $("#lostCount").textContent = items.filter(x => x.type === "lost" && !x.returned).length;
    $("#returnedCount").textContent = items.filter(x => x.returned).length;

    $("#adminList").innerHTML = isAdmin
      ? (items.length ? items.map(item => `
        <div class="admin-row">
          <span class="admin-name">${esc(item.name)}<br><small>${item.type === "found" ? "습득물" : "분실 신고"} · ${esc(item.place)}${item.type === "found" ? ` · 보관: ${esc(item.storage || "미기재")}` : ""} · ${esc(item.status)}</small></span>
          ${item.status === "approved" ? `<button data-action="return" data-id="${esc(item.id)}">반환 완료</button>` : ""}
          <button data-action="delete" data-id="${esc(item.id)}">삭제</button>
        </div>`).join("") : '<p class="muted">등록된 게시물이 없습니다.</p>')
      : "";
  }

  async function uploadPhoto(file) {
    if (!file || file.size === 0) return null;
    if (file.size > MAX_IMAGE_BYTES) throw new Error("사진은 3MB 이하만 등록할 수 있습니다.");
    if (!ALLOWED_TYPES.includes(file.type)) throw new Error("JPG, PNG, WEBP 사진만 등록할 수 있습니다.");
    const extension = ({ "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp" })[file.type];
    const path = `${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: "3600", contentType: file.type, upsert: false
    });
    if (error) throw error;
    return path;
  }

  async function submitReport(form, type) {
    if (!supabase) return toast("먼저 config.js의 Supabase 설정을 완료하세요.");
    if (busy) return;
    const button = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    let uploadedPath = null;
    busy = true;
    button.disabled = true;
    try {
      const file = fd.get("photo");
      uploadedPath = await uploadPhoto(file);
      const payload = {
        type,
        title: String(fd.get("name") || "").trim(),
        category: String(fd.get("category") || ""),
        report_date: String(fd.get("date") || ""),
        location: String(fd.get("place") || "").trim(),
        description: String(fd.get("description") || "").trim(),
        storage_location: type === "found" ? String(fd.get("storage") || "").trim() : null,
        image_path: uploadedPath,
        status: "approved"
      };
      const { error } = await supabase.from("reports").insert(payload);
      if (error) throw error;

      form.reset();
      form.querySelector('[name="date"]').value = today();
      toast("등록되었습니다. 게시판에서 바로 확인할 수 있습니다.");
      await loadItems();
      location.hash = "#items";
    } catch (error) {
      console.error(error);
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([uploadedPath]);
        if (cleanupError) console.warn("실패한 신고의 사진 정리 실패:", cleanupError.message);
      }
      toast(`등록 실패: ${error.message || "잠시 후 다시 시도해 주세요."}`);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }

  function showDetail(item) {
    $("#detailContent").innerHTML = `
      ${item.photo ? `<img class="detail-photo" src="${esc(item.photo)}" alt="${esc(item.name)}">` : `<div class="detail-placeholder">${iconFor(item.category)}</div>`}
      <div class="detail-body">
        <span class="pill ${item.type === "lost" ? "lost" : ""}">${item.type === "found" ? "습득물" : "분실 신고"}</span>
        ${item.returned ? '<span class="pill returned">반환 완료</span>' : ""}
        <h2>${esc(item.name)}</h2>
        <p>${esc(item.description) || "추가 설명이 없습니다."}</p>
        <div class="detail-meta">
          <div><span>카테고리</span><b>${esc(item.category)}</b></div>
          <div><span>${item.type === "found" ? "발견 날짜" : "분실 날짜"}</span><b>${formatDate(item.date)}</b></div>
          <div><span>장소</span><b>${esc(item.place)}</b></div>
          ${item.type === "found" ? `<div><span>보관 장소</span><b>${esc(item.storage || "미기재")}</b></div>` : ""}
          <div><span>게시물 유형</span><b>${item.type === "found" ? "습득물" : "분실 신고"}</b></div>
        </div>
        <p>물건의 주인이라고 생각되면 담당 선생님 또는 학교 지정 분실물 보관 장소에 문의해 주세요. 게시물에 개인정보를 남기지 마세요.</p>
      </div>`;
    $("#detailDialog").showModal();
  }

  async function checkAdmin() {
    const { data, error } = await supabase.rpc("is_findit_admin");
    if (error || data !== true) {
      await supabase.auth.signOut();
      throw new Error("이 계정에는 Findit 관리자 권한이 없습니다.");
    }
  }

  async function login(event) {
    event.preventDefault();
    if (!supabase) return toast("Supabase 설정을 먼저 완료하세요.");
    const fd = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: String(fd.get("email")).trim(),
        password: String(fd.get("password"))
      });
      if (error) throw error;
      await checkAdmin();
      isAdmin = true;
      $("#adminLogin").hidden = true;
      $("#adminPanel").hidden = false;
      await loadItems();
      toast("관리자 로그인 성공");
    } catch (error) {
      console.error(error);
      isAdmin = false;
      toast(error.message || "로그인에 실패했습니다.");
    } finally {
      button.disabled = false;
    }
  }

  async function logout() {
    if (!supabase) return;
    await supabase.auth.signOut();
    isAdmin = false;
    $("#adminDialog").close();
    await loadItems();
    toast("로그아웃했습니다.");
  }

  async function adminAction(action, id) {
    const item = items.find(x => x.id === id);
    if (!item) return;
    try {
      if (action === "delete") {
        if (!confirm("이 게시물을 삭제할까요?")) return;
        const { error } = await supabase.from("reports").delete().eq("id", id);
        if (error) throw error;
        if (item.imagePath) {
          const { error: storageError } = await supabase.storage.from(BUCKET).remove([item.imagePath]);
          if (storageError) console.warn("게시물은 삭제됐지만 사진 삭제는 실패했습니다.", storageError.message);
        }
      } else {
        const { error } = await supabase.from("reports").update({ status: "returned" }).eq("id", id);
        if (error) throw error;
      }
      toast("관리 작업을 완료했습니다.");
      await loadItems();
    } catch (error) {
      console.error(error);
      toast(`작업 실패: ${error.message || "권한 또는 SQL 정책을 확인하세요."}`);
    }
  }

  function subscribeRealtime() {
    if (!supabase || realtimeChannel) return;
    realtimeChannel = supabase.channel("findit-reports-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => loadItems())
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR") console.warn("Realtime 연결에 실패했습니다. 60초마다 다시 조회합니다.");
      });
  }

  function bindEvents() {
    $("#lostForm").addEventListener("submit", e => { e.preventDefault(); submitReport(e.currentTarget, "lost"); });
    $("#foundForm").addEventListener("submit", e => { e.preventDefault(); submitReport(e.currentTarget, "found"); });
    ["searchInput", "typeFilter", "categoryFilter", "statusFilter"].forEach(id =>
      $("#" + id).addEventListener("input", render)
    );

    $("#adminOpen").addEventListener("click", () => {
      $("#adminLogin").hidden = false;
      $("#adminPanel").hidden = true;
      $("#adminDialog").showModal();
    });
    $("#adminLoginForm").addEventListener("submit", login);
    $("#adminLogoutBtn").addEventListener("click", logout);

    document.addEventListener("click", event => {
      if (event.target.matches("[data-close]")) event.target.closest("dialog").close();
      const card = event.target.closest(".item-card");
      if (card) {
        const item = items.find(x => x.id === card.dataset.id);
        if (item) showDetail(item);
      }
      const actionButton = event.target.closest("[data-action]");
      if (actionButton) adminAction(actionButton.dataset.action, actionButton.dataset.id);
    });

    document.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && event.target.classList.contains("item-card")) {
        event.preventDefault();
        event.target.click();
      }
    });

    document.querySelectorAll('input[type="date"]').forEach(input => {
      input.max = today();
      input.value = today();
    });
  }

  async function restoreAdminSession() {
    if (!supabase) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    try {
      await checkAdmin();
      isAdmin = true;
      $("#adminLogin").hidden = true;
      $("#adminPanel").hidden = false;
      await loadItems();
    } catch (error) {
      console.warn(error.message);
    }
  }

  async function init() {
    bindEvents();
    if (!supabase) {
      toast("config.js에 Supabase Project URL과 Publishable key를 입력하세요.");
      render();
      return;
    }
    await restoreAdminSession();
    await loadItems();
    subscribeRealtime();
    window.setInterval(loadItems, 60000); // fallback if realtime is unavailable
  }

  init();
})();
