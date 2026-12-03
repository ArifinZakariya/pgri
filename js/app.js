(function () {
  "use strict";

  var DATA = window.PETAK_EKOLOGI || [];
  var VISITED_KEY = "utek-visited-v1";
  var BASE_KEY = "utek-base-url-v1";
  var COLS = 4;
  var lastCardKey = null;

  var $ = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad(nomor) {
    return String(nomor).padStart(2, "0");
  }

  function petakByNumber(nomor) {
    for (var i = 0; i < DATA.length; i += 1) {
      if (DATA[i].nomor === nomor) return DATA[i];
    }
    return null;
  }

  function getVisited() {
    try {
      var raw = window.localStorage.getItem(VISITED_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function saveVisited(list) {
    try {
      window.localStorage.setItem(VISITED_KEY, JSON.stringify(list));
    } catch (error) {
      /* localStorage bisa tidak tersedia saat dibuka dari file lokal. */
    }
  }

  function markVisited(nomor) {
    var list = getVisited();
    if (list.indexOf(nomor) === -1) {
      list.push(nomor);
      saveVisited(list);
    }
  }

  function getSavedBase() {
    try {
      return window.localStorage.getItem(BASE_KEY) || "";
    } catch (error) {
      return "";
    }
  }

  function saveBase(value) {
    try {
      window.localStorage.setItem(BASE_KEY, value);
    } catch (error) {
      /* abaikan */
    }
  }

  function isHttpUrl(value) {
    if (!value) return false;
    try {
      var url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch (error) {
      return false;
    }
  }

  function currentWebBase() {
    if (!isHttpUrl(window.location.href)) return "";
    var url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    return url.toString();
  }

  function buildPetakUrl(base, nomor) {
    var url = new URL(base);
    url.search = "";
    url.hash = "";
    url.searchParams.set("petak", String(nomor));
    return url.toString();
  }

  function buildKreditUrl(base) {
    var url = new URL(base);
    url.search = "";
    url.hash = "";
    url.searchParams.set("view", "kredit");
    return url.toString();
  }

  function createQrSvg(text, size) {
    var qr = window.qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({
      cellSize: size || 3,
      margin: 2,
      scalable: true,
      alt: "Barcode " + text
    });
  }

  function downloadQrPng(svg, filename) {
    if (!svg) return;

    var size = 900;
    var clone = svg.cloneNode(true);
    clone.setAttribute("width", String(size));
    clone.setAttribute("height", String(size));
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

    var xml = new XMLSerializer().serializeToString(clone);
    var image = new Image();

    image.onload = function () {
      var canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      var context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size, size);
      context.drawImage(image, 0, 0, size, size);

      var triggerDownload = function (href) {
        var link = document.createElement("a");
        link.href = href;
        link.download = filename + ".png";
        document.body.appendChild(link);
        link.click();
        link.remove();
      };

      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            triggerDownload(canvas.toDataURL("image/png"));
            return;
          }
          var url = URL.createObjectURL(blob);
          triggerDownload(url);
          window.setTimeout(function () {
            URL.revokeObjectURL(url);
          }, 1500);
        }, "image/png");
      } else {
        triggerDownload(canvas.toDataURL("image/png"));
      }
    };

    image.onerror = function () {
      window.alert("Gagal membuat berkas PNG. Silakan coba lagi.");
    };

    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  }

  function parseRoute() {
    var params = new URLSearchParams(window.location.search);
    var view = params.get("view");
    var petak = parseInt(params.get("petak"), 10);

    if (petak && petakByNumber(petak)) {
      return { name: "petak", nomor: petak };
    }
    if (view === "papan") return { name: "papan" };
    if (view === "cetak") return { name: "cetak" };
    if (view === "kredit") return { name: "kredit" };
    return { name: "opening" };
  }

  function setView(name) {
    var target = $("#view-" + name);
    var views = document.querySelectorAll(".view");
    for (var i = 0; i < views.length; i += 1) {
      views[i].classList.toggle("is-active", views[i] === target);
    }
    var navLinks = document.querySelectorAll(".site-nav a");
    for (var j = 0; j < navLinks.length; j += 1) {
      var href = navLinks[j].getAttribute("href");
      var active = false;
      if (name === "opening") active = href === "./";
      if (name === "papan") active = href.indexOf("papan") !== -1;
      if (name === "cetak") active = href.indexOf("cetak") !== -1;
      if (name === "kredit") active = href.indexOf("kredit") !== -1;
      if (active) {
        navLinks[j].setAttribute("aria-current", "page");
      } else {
        navLinks[j].removeAttribute("aria-current");
      }
    }
    window.scrollTo(0, 0);
  }

  function renderBoard() {
    var board = $("#board");
    var visited = getVisited();
    var html = "";

    DATA.forEach(function (petak) {
      var index = petak.nomor - 1;
      var rowFromBottom = Math.floor(index / COLS);
      var row = 5 - rowFromBottom;
      var col = rowFromBottom % 2 === 0
        ? (index % COLS) + 1
        : COLS - (index % COLS);
      var isVisited = visited.indexOf(petak.nomor) !== -1;
      var tone = petak.nomor % 2 === 0 ? "tone-red" : "tone-green";

      html += "<a class=\"tile " + tone + (isVisited ? " is-visited" : "") + "\" "
        + "href=\"?petak=" + petak.nomor + "\" "
        + "style=\"grid-row:" + row + ";grid-column:" + col + "\" "
        + "aria-label=\"Buka petak " + petak.nomor + ", " + escapeHtml(petak.tema) + "\">"
        + "<span class=\"tile-no\">" + pad(petak.nomor) + "</span>"
        + "<span class=\"tile-theme\">" + escapeHtml(petak.tema) + "</span>"
        + "<span class=\"tile-foot\">2 materi &middot; 2 soal</span>"
        + (isVisited
          ? "<span class=\"tile-check\" title=\"Sudah dibuka\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 12.5l4.2 4.2L19 7\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg></span>"
          : "")
        + "</a>";
    });

    board.innerHTML = html;
  }

  function shuffleDraw(petak) {
    var deck = [
      { type: "materi", index: 0 },
      { type: "materi", index: 1 },
      { type: "soal", index: 0 },
      { type: "soal", index: 1 }
    ];
    var candidates = deck.filter(function (item) {
      return item.type + item.index !== lastCardKey;
    });
    if (!candidates.length) candidates = deck;
    var chosen = candidates[Math.floor(Math.random() * candidates.length)];
    lastCardKey = chosen.type + chosen.index;
    return chosen;
  }

  function drawCardSkeleton(petak, card) {
    var isMateri = card.type === "materi";
    var data = isMateri ? petak.materi[card.index] : petak.soal[card.index];
    var label = isMateri ? "Materi" : "Soal";
    var position = (card.index + 1) + " dari 2";

    var body = "";
    if (isMateri) {
      body = "<p class=\"card-kicker\">Tahukah kamu?</p>"
        + "<h2 class=\"card-title\">" + escapeHtml(data.judul) + "</h2>"
        + "<p class=\"material-text\">" + escapeHtml(data.isi) + "</p>";
    } else {
      body = "<p class=\"card-kicker\">Ayo jawab!</p>"
        + "<h2 class=\"card-title question-text\">" + escapeHtml(data.pertanyaan) + "</h2>"
        + "<div class=\"options\" role=\"group\" aria-label=\"Pilihan jawaban\">"
        + data.pilihan.map(function (pilihan, index) {
          return "<button class=\"option\" type=\"button\" data-index=\"" + index + "\">"
            + "<span class=\"option-letter\">" + String.fromCharCode(65 + index) + "</span>"
            + "<span class=\"option-text\">" + escapeHtml(pilihan) + "</span>"
            + "</button>";
        }).join("")
        + "</div>"
        + "<div class=\"feedback\" id=\"answerFeedback\" hidden></div>";
    }

    return "<article class=\"draw-card " + (isMateri ? "is-materi" : "is-soal") + "\" data-type=\"" + card.type + "\">"
      + "<div class=\"draw-top\">"
      + "<span class=\"draw-tag\">" + label + "</span>"
      + "<span class=\"draw-count\">" + label + " " + position + " &middot; Petak " + pad(petak.nomor) + "</span>"
      + "</div>"
      + "<div class=\"draw-body\">" + body + "</div>"
      + "</article>";
  }

  function renderCard(petak) {
    var stage = $("#cardStage");
    var card = shuffleDraw(petak);
    var isMateri = card.type === "materi";

    stage.innerHTML = drawCardSkeleton(petak, card);

    if (!isMateri) {
      var soal = petak.soal[card.index];
      var options = Array.prototype.slice.call(stage.querySelectorAll(".option"));
      var answered = false;

      options.forEach(function (button) {
        button.addEventListener("click", function () {
          if (answered) return;
          answered = true;

          var chosen = parseInt(button.getAttribute("data-index"), 10);
          var isCorrect = chosen === soal.jawaban;

          options.forEach(function (item) {
            item.disabled = true;
            var idx = parseInt(item.getAttribute("data-index"), 10);
            if (idx === soal.jawaban) item.classList.add("is-correct");
          });

          if (!isCorrect) button.classList.add("is-wrong");

          var feedback = $("#answerFeedback");
          feedback.className = "feedback " + (isCorrect ? "is-success" : "is-error");
          feedback.innerHTML = "<strong>" + (isCorrect ? "Tepat sekali!" : "Belum tepat.") + "</strong>"
            + "<p>Jawaban yang benar: <b>" + String.fromCharCode(65 + soal.jawaban) + ". "
            + escapeHtml(soal.pilihan[soal.jawaban]) + "</b></p>"
            + "<p>" + escapeHtml(soal.penjelasan) + "</p>";
          feedback.hidden = false;
        });
      });
    }
  }

  function renderContents(petak) {
    var html = "";

    petak.materi.forEach(function (materi, index) {
      html += "<details class=\"content-item\">"
        + "<summary><span class=\"mini-tag tag-green\">Materi " + (index + 1) + "</span>"
        + "<span>" + escapeHtml(materi.judul) + "</span></summary>"
        + "<p>" + escapeHtml(materi.isi) + "</p>"
        + "</details>";
    });

    petak.soal.forEach(function (soal, index) {
      var choices = soal.pilihan.map(function (pilihan, i) {
        var marker = String.fromCharCode(65 + i);
        return "<li" + (i === soal.jawaban ? " class=\"is-answer\"" : "") + ">"
          + marker + ". " + escapeHtml(pilihan) + "</li>";
      }).join("");

      html += "<details class=\"content-item\">"
        + "<summary><span class=\"mini-tag tag-red\">Soal " + (index + 1) + "</span>"
        + "<span>" + escapeHtml(soal.pertanyaan) + "</span></summary>"
        + "<ul class=\"choice-list\">" + choices + "</ul>"
        + "<p class=\"answer-note\">Jawaban: " + String.fromCharCode(65 + soal.jawaban) + ". "
        + escapeHtml(soal.pilihan[soal.jawaban]) + "</p>"
        + "<p>" + escapeHtml(soal.penjelasan) + "</p>"
        + "</details>";
    });

    $("#petakContents").innerHTML = html;
  }

  function renderPetakQr(petak) {
    var box = $("#petakQr");
    var note = $("#petakQrNote");
    var base = currentWebBase();

    if (!base) {
      box.innerHTML = "<span class=\"qr-empty\">QR aktif setelah web dibuka melalui alamat http/https.</span>";
      note.textContent = "Saat ini web dibuka sebagai file lokal, jadi barcode belum bisa dipindai ponsel.";
      return;
    }

    var url = buildPetakUrl(base, petak.nomor);
    box.innerHTML = createQrSvg(url, 4);
    note.textContent = "Arahkan kamera ponsel ke barcode untuk membuka petak ini lagi.";
  }

  function renderPetak(nomor) {
    var petak = petakByNumber(nomor);
    if (!petak) return;

    markVisited(nomor);
    lastCardKey = null;

    $("#petakBadge").textContent = "Petak " + pad(petak.nomor);
    $("#petakTheme").textContent = petak.tema;
    $("#sideNomor").textContent = pad(petak.nomor);
    document.title = "Petak " + pad(petak.nomor) + " - " + petak.tema + " - Ular Tangga Ekologi";

    renderContents(petak);
    renderPetakQr(petak);
    renderCard(petak);

    var prev = petak.nomor > 1 ? petak.nomor - 1 : DATA.length;
    var next = petak.nomor < DATA.length ? petak.nomor + 1 : 1;
    $("#prevPetak").href = "?petak=" + prev;
    $("#nextPetak").href = "?petak=" + next;
  }

  function initPrintBase() {
    var saved = getSavedBase();
    var initial = isHttpUrl(saved) ? saved : (currentWebBase() || "");
    $("#baseUrl").value = initial;
    renderQrSheet(initial);

    $("#applyBase").addEventListener("click", function () {
      var value = $("#baseUrl").value.trim();
      if (!value) {
        saveBase("");
        renderQrSheet("");
        return;
      }
      if (!isHttpUrl(value)) {
        setBaseNote("Alamat belum valid. Gunakan alamat lengkap yang diawali https:// atau http://", true);
        $("#fileWarning").hidden = true;
        return;
      }
      saveBase(value);
      renderQrSheet(value);
    });

    $("#baseUrl").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        $("#applyBase").click();
      }
    });

    $("#useCurrent").addEventListener("click", function () {
      var base = currentWebBase();
      if (!base) {
        setBaseNote("Web sedang dibuka dari file lokal. Unggah dulu ke hosting, atau tempel alamat web manual.", true);
        $("#fileWarning").hidden = false;
        return;
      }
      $("#baseUrl").value = base;
      saveBase(base);
      renderQrSheet(base);
    });

    $("#printBtn").addEventListener("click", function () {
      window.print();
    });

    $("#qrGrid").addEventListener("click", function (event) {
      var button = event.target && event.target.closest
        ? event.target.closest(".qr-download")
        : null;
      if (!button) return;

      var card = button.closest(".qr-card");
      var svg = card ? card.querySelector(".qr-code svg") : null;
      downloadQrPng(svg, button.getAttribute("data-file") || "barcode");
    });
  }

  function setBaseNote(text, isError) {
    var note = $("#baseNote");
    note.textContent = text;
    note.classList.toggle("is-error", Boolean(isError));
  }

  function renderQrSheet(base) {
    var grid = $("#qrGrid");
    var warning = $("#fileWarning");
    var validBase = isHttpUrl(base);
    var html = "";

    if (!validBase) {
      setBaseNote("Isi alamat web terlebih dahulu agar barcode dapat dipindai.", false);
      warning.hidden = false;
    } else {
      var example = buildPetakUrl(base, 1);
      setBaseNote("Barcode mengarah ke: " + example, false);
      warning.hidden = true;
    }

    DATA.forEach(function (petak) {
      var qr = "";
      var target = "";

      if (validBase) {
        target = buildPetakUrl(base, petak.nomor);
        try {
          qr = "<div class=\"qr-code\">" + createQrSvg(target, 3) + "</div>";
        } catch (error) {
          qr = "<div class=\"qr-code qr-error\">Barcode gagal dibuat</div>";
        }
      } else {
        qr = "<div class=\"qr-code qr-placeholder\">Atur alamat web</div>";
      }

      html += "<article class=\"qr-card\">"
        + "<div class=\"qr-card-head\">"
        + "<span class=\"qr-no\">" + pad(petak.nomor) + "</span>"
        + "<span class=\"qr-theme\">" + escapeHtml(petak.tema) + "</span>"
        + "</div>"
        + qr
        + "<p class=\"qr-card-foot\">Petak " + petak.nomor + " &middot; 2 materi &amp; 2 soal</p>"
        + "<p class=\"qr-card-url\" title=\"" + escapeHtml(target) + "\">" + escapeHtml(target || "belum ada alamat") + "</p>"
        + (validBase
          ? "<button class=\"btn btn-soft qr-download no-print\" type=\"button\" data-file=\"barcode-petak-" + pad(petak.nomor) + "\">Unduh PNG</button>"
          : "")
        + "</article>";
    });

    var creditQr = "";
    var creditTarget = "";

    if (validBase) {
      creditTarget = buildKreditUrl(base);
      try {
        creditQr = "<div class=\"qr-code\">" + createQrSvg(creditTarget, 3) + "</div>";
      } catch (error) {
        creditQr = "<div class=\"qr-code qr-error\">Barcode gagal dibuat</div>";
      }
    } else {
      creditQr = "<div class=\"qr-code qr-placeholder\">Atur alamat web</div>";
    }

    html += "<article class=\"qr-card qr-card-kredit\">"
      + "<div class=\"qr-card-head\">"
      + "<span class=\"qr-no qr-no-kredit\">K</span>"
      + "<span class=\"qr-theme\">Kredit &amp; Pengantar</span>"
      + "</div>"
      + creditQr
      + "<p class=\"qr-card-foot\">Kredit &middot; Producer &amp; Developer</p>"
      + "<p class=\"qr-card-url\" title=\"" + escapeHtml(creditTarget) + "\">" + escapeHtml(creditTarget || "belum ada alamat") + "</p>"
      + (validBase
        ? "<button class=\"btn btn-soft qr-download no-print\" type=\"button\" data-file=\"barcode-kredit\">Unduh PNG</button>"
        : "")
      + "</article>";

    grid.innerHTML = html;
  }

  function init() {
    var route = parseRoute();

    if (route.name === "papan") {
      setView("papan");
      document.title = "Papan Petak - Ular Tangga Ekologi";
      renderBoard();

      $("#resetVisited").addEventListener("click", function () {
        saveVisited([]);
        renderBoard();
        var button = $("#resetVisited");
        button.textContent = "Kunjungan direset";
        window.setTimeout(function () {
          button.textContent = "Reset kunjungan";
        }, 1600);
      });
    } else if (route.name === "petak") {
      setView("petak");
      renderPetak(route.nomor);
    } else if (route.name === "cetak") {
      setView("cetak");
      document.title = "Cetak Barcode - Ular Tangga Ekologi";
      initPrintBase();
    } else if (route.name === "kredit") {
      setView("kredit");
      document.title = "Kredit & Pengantar - Ular Tangga Ekologi";
    } else {
      setView("opening");
      document.title = "Ular Tangga Ekologi";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
