(function () {
  "use strict";

  var activeAnimations = new WeakMap();
  var counterFrames = new WeakMap();
  var dialogOpeners = new WeakMap();
  var dialogsClosing = new WeakSet();
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function cancelAnimation(element) {
    var animation = activeAnimations.get(element);

    if (animation) {
      animation.cancel();
      activeAnimations.delete(element);
    }
  }

  function animateElement(element, keyframes, options, onFinish) {
    cancelAnimation(element);

    if (reducedMotion.matches || typeof element.animate !== "function") {
      if (onFinish) {
        onFinish();
      }
      return null;
    }

    var animation = element.animate(keyframes, options);
    activeAnimations.set(element, animation);

    if (onFinish) {
      animation.addEventListener("finish", function () {
        if (activeAnimations.get(element) === animation) {
          activeAnimations.delete(element);
          onFinish();
        }
      }, { once: true });
    }

    return animation;
  }

  function reportError(feature, error) {
    console.error("好正網站互動「" + feature + "」發生錯誤。", error);
  }

  function updateStatus(element, message, state) {
    if (!element) {
      return;
    }

    element.textContent = message;
    element.hidden = false;
    if (state) {
      element.dataset.state = state;
    } else {
      delete element.dataset.state;
    }
  }

  function addMediaQueryChangeListener(query, listener) {
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", listener);
    } else if (typeof query.addListener === "function") {
      query.addListener(listener);
    }
  }

  function initializeNavigation() {
    var toggle = document.querySelector("[data-menu-toggle]");
    var navigation = document.querySelector("[data-site-navigation]");

    if (!toggle || !navigation) {
      return;
    }

    var mobileQuery = window.matchMedia("(max-width: 47.99rem)");
    var projectMenus = navigation.querySelectorAll(".project-menu details");

    function closeProjectMenus() {
      projectMenus.forEach(function (menu) {
        menu.open = false;
      });
    }

    function syncNavigation() {
      navigation.hidden = mobileQuery.matches;
      toggle.setAttribute("aria-expanded", "false");
      closeProjectMenus();
    }

    syncNavigation();
    addMediaQueryChangeListener(mobileQuery, syncNavigation);

    toggle.addEventListener("click", function () {
      if (!mobileQuery.matches) {
        navigation.hidden = false;
        toggle.setAttribute("aria-expanded", "false");
        return;
      }

      var isExpanded = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!isExpanded));
      navigation.hidden = isExpanded;
    });

    navigation.addEventListener("click", function (event) {
      if (event.target.closest("a") && mobileQuery.matches) {
        navigation.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("click", function (event) {
      if (!(event.target instanceof Element) || !event.target.closest(".project-menu")) {
        closeProjectMenus();
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") {
        return;
      }

      var openMenu = Array.prototype.find.call(projectMenus, function (menu) {
        return menu.open;
      });

      closeProjectMenus();
      if (mobileQuery.matches && toggle.getAttribute("aria-expanded") === "true") {
        navigation.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      } else if (openMenu) {
        openMenu.querySelector("summary").focus();
      }
    });
  }

  function initializeBookingForm() {
    var form = document.querySelector("[data-booking-form]");
    var status = document.querySelector("[data-form-status]");

    if (!form) {
      return;
    }
    if (!status) {
      reportError("預約表單", new Error("找不到預約表單狀態訊息區。"));
      return;
    }

    var projectField = form.querySelector("#visitor-project");
    var nameField = form.querySelector("#visitor-name");
    var phoneField = form.querySelector("#visitor-phone");
    var budgetField = form.querySelector("#visitor-budget");
    var dateField = form.querySelector("#visitor-date");
    var messageField = form.querySelector("#visitor-message");
    var fields = [projectField, nameField, phoneField, budgetField, dateField];

    if (fields.some(function (field) { return !field; })) {
      reportError("預約表單", new Error("表單缺少必要欄位。"));
      updateStatus(status, "表單載入不完整，請重新整理後再試。", "error");
      return;
    }

    function getLocalDateValue(date) {
      var year = date.getFullYear();
      var month = String(date.getMonth() + 1).padStart(2, "0");
      var day = String(date.getDate()).padStart(2, "0");
      return year + "-" + month + "-" + day;
    }

    dateField.min = getLocalDateValue(new Date());

    fields.forEach(function (field) {
      field.addEventListener("input", function () {
        field.removeAttribute("aria-invalid");
      });
      field.addEventListener("change", function () {
        field.removeAttribute("aria-invalid");
      });
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      fields.forEach(function (field) {
        field.removeAttribute("aria-invalid");
      });

      var errors = [];
      var firstInvalidField = null;
      function addError(field, message) {
        field.setAttribute("aria-invalid", "true");
        errors.push(message);
        if (!firstInvalidField) {
          firstInvalidField = field;
        }
      }

      var selectedProject = projectField.options[projectField.selectedIndex];
      var normalizedPhone = phoneField.value.replace(/[\s-]/g, "");
      var budgetOption = budgetField.options[budgetField.selectedIndex];
      var dateValue = dateField.value;
      var today = getLocalDateValue(new Date());
      var parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(dateValue)
        ? new Date(dateValue + "T00:00:00")
        : null;
      var dateIsValid = parsedDate !== null &&
        !Number.isNaN(parsedDate.getTime()) &&
        getLocalDateValue(parsedDate) === dateValue;

      if (!projectField.value || !selectedProject || !selectedProject.value) {
        addError(projectField, "請選擇想預約的建案。");
      }
      if (!nameField.value.trim()) {
        addError(nameField, "請填寫姓名。");
      }
      if (!/^09\d{8}$/.test(normalizedPhone)) {
        addError(phoneField, "手機號碼需為 09 開頭的 10 碼數字，可輸入空格或連字號分隔。");
      }
      if (!budgetField.value || !budgetOption || !budgetOption.value) {
        addError(budgetField, "請選擇預算範圍；尚未決定也可選擇「尚未決定」。");
      }
      if (!dateValue) {
        addError(dateField, "請選擇希望賞屋日期。");
      } else if (!dateIsValid) {
        addError(dateField, "賞屋日期格式無效，請重新選擇日期。");
      } else if (dateValue < today) {
        addError(dateField, "賞屋日期不可早於今天，請選擇今天或之後的日期。");
      }

      if (errors.length) {
        updateStatus(status, "資料尚未通過檢查：\n" + errors.join("\n"), "error");
        firstInvalidField.focus();
        return;
      }

      var projectName = selectedProject.textContent.trim();
      var budgetName = budgetOption.textContent.trim();
      var visitDate = dateValue;
      try {
        visitDate = new Intl.DateTimeFormat("zh-TW").format(parsedDate);
      } catch (error) {
        reportError("預約日期格式化", error);
      }
      var summary = [
        "預約資料已在本機完成檢查；此展示網站不會傳送或儲存資料。",
        "建案：" + projectName,
        "姓名：" + nameField.value.trim(),
        "手機：" + normalizedPhone,
        "預算：" + budgetName,
        "賞屋日期：" + visitDate
      ];

      if (messageField && messageField.value.trim()) {
        summary.push("補充需求：" + messageField.value.trim());
      }

      updateStatus(status, summary.join("\n"), "success");
    });
  }

  function createProjectCard(project) {
    var card = document.createElement("li");
    var link = document.createElement("a");
    var image = document.createElement("img");
    var content = document.createElement("div");
    var meta = document.createElement("p");
    var heading = document.createElement("h3");
    var slogan = document.createElement("p");
    var price = document.createElement("p");
    var more = document.createElement("span");

    card.className = "project-card";
    card.dataset.projectId = String(project.id);
    card.dataset.region = project.region;
    card.dataset.areaMin = String(project.areaMin);
    card.dataset.areaMax = String(project.areaMax);
    card.dataset.priceMin = String(project.priceMin);
    card.dataset.priceMax = String(project.priceMax);
    link.className = "project-card__link";
    link.href = project.page;
    image.src = project.image.src;
    image.alt = project.image.alt;
    image.loading = "lazy";
    content.className = "project-card__content";
    meta.className = "project-card__meta";
    meta.textContent = project.region + "｜" + project.areaRange;
    heading.textContent = project.name;
    slogan.className = "project-card__slogan";
    slogan.textContent = project.slogan;
    price.className = "project-card__price";
    price.textContent = project.priceRange;
    more.className = "project-card__more";
    more.textContent = "查看建案介紹 →";

    content.append(meta, heading, slogan, price, more);
    link.append(image, content);
    card.append(link);
    return card;
  }

  function renderProjectLists() {
    var data = window.HZ_DATA;

    if (!data || !Array.isArray(data.projects)) {
      return;
    }

    document.querySelectorAll("[data-project-list]").forEach(function (list) {
      var limit = Number(list.dataset.projectLimit);
      var projects = Number.isFinite(limit) && limit > 0
        ? data.projects.slice(0, limit)
        : data.projects;

      projects.forEach(function (project) {
        list.append(createProjectCard(project));
      });
    });
  }

  function renderProjectDetails() {
    var main = document.querySelector("[data-project-detail]");
    var data = window.HZ_DATA;

    if (!main || !data || !Array.isArray(data.projects)) {
      return;
    }

    var projectId = Number(main.dataset.projectId);
    var project = data.projects.find(function (item) {
      return item.id === projectId;
    });

    if (!project) {
      return;
    }

    document.title = project.name + "｜" + data.company.name;
    main.querySelector("[data-project-name]").textContent = project.name;
    main.querySelector("[data-project-slogan]").textContent = project.slogan;

    var image = main.querySelector("[data-project-image]");
    image.src = project.image.src;
    image.alt = project.image.alt;
    image.addEventListener("error", function () {
      image.hidden = true;
    });

    var features = main.querySelector("[data-project-highlights]");
    project.highlights.forEach(function (highlight) {
      var item = document.createElement("li");
      item.textContent = highlight;
      features.append(item);
    });

    var facts = [
      ["區域", project.region],
      ["坪數範圍", project.areaRange],
      ["總價範圍", project.priceRange],
      ["房型選項", project.roomTypes.join("、")],
      ["車位價格", project.parkingPrice]
    ];
    var factList = main.querySelector("[data-project-facts]");

    facts.forEach(function (fact) {
      var item = document.createElement("li");
      var label = document.createElement("strong");
      var value = document.createElement("span");

      label.textContent = fact[0] + "：";
      value.textContent = fact[1];
      item.append(label, value);
      factList.append(item);
    });
  }

  function getProjectOrder(project, order) {
    if (order === "area-desc") {
      return project.areaMax;
    }
    return project.priceMin;
  }

  function updateProjectList(list, projects, activeFilters, sortOrder, shouldAnimate) {
    var visibleProjects = projects.filter(function (project) {
      var matchesRegion = !activeFilters.region || project.region.indexOf(activeFilters.region) === 0;
      var matchesArea = !activeFilters.area || project.areaMax >= Number(activeFilters.area);
      var budgetLimit = activeFilters.budget || activeFilters.price;
      var matchesPrice = !budgetLimit || project.priceMin <= Number(budgetLimit);
      return matchesRegion && matchesArea && matchesPrice;
    });

    visibleProjects.sort(function (first, second) {
      var difference = getProjectOrder(first, sortOrder) - getProjectOrder(second, sortOrder);
      return sortOrder === "price-desc" || sortOrder === "area-desc" ? -difference : difference;
    });

    var cards = new Map();
    var previousPositions = new Map();

    list.querySelectorAll("[data-project-id]").forEach(function (card) {
      cancelAnimation(card);
      cards.set(Number(card.dataset.projectId), card);
      if (!card.hidden) {
        previousPositions.set(Number(card.dataset.projectId), card.getBoundingClientRect());
      }
      card.hidden = true;
    });

    visibleProjects.forEach(function (project) {
      var card = cards.get(project.id);
      if (card) {
        card.hidden = false;
        list.append(card);
      }
    });

    if (!shouldAnimate || reducedMotion.matches) {
      return;
    }

    visibleProjects.forEach(function (project) {
      var card = cards.get(project.id);
      var previous = previousPositions.get(project.id);

      if (!card || !previous) {
        return;
      }

      var current = card.getBoundingClientRect();
      var deltaX = previous.left - current.left;
      var deltaY = previous.top - current.top;

      if (!deltaX && !deltaY) {
        return;
      }

      // 動畫速度：排序 FLIP 的 420ms 可依需求調整。
      animateElement(card, [
        { transform: "translate(" + deltaX + "px, " + deltaY + "px)" },
        { transform: "translate(0, 0)" }
      ], {
        duration: 420,
        easing: "cubic-bezier(0.2, 0.75, 0.25, 1)"
      });
    });
  }

  function initializeProjectFilters() {
    var list = document.querySelector("#project-results");
    var data = window.HZ_DATA;

    if (!list || !data || !Array.isArray(data.projects)) {
      return;
    }

    var filterForm = document.querySelector("[data-project-filter-form]");
    var budgetForm = document.querySelector("[data-budget-form]");
    var status = document.querySelector("[data-directory-status]");
    var sortButtons = document.querySelectorAll("[data-sort]");
    var activeFilters = { region: "", area: "", price: "", budget: "" };
    var sortOrder = "price-asc";

    function updateList(shouldAnimate) {
      updateProjectList(list, data.projects, activeFilters, sortOrder, shouldAnimate);
      var visibleCount = list.querySelectorAll(".project-card:not([hidden])").length;
      var priceNote = activeFilters.budget
        ? "快速預算優先於總價上限選單；總價依各案最低入門總價判斷，不代表所選坪數對應戶型可在此預算內購得。"
        : (activeFilters.price
          ? "總價依各案最低入門總價判斷，不代表所選坪數對應戶型可在此預算內購得。"
          : "");

      if (status) {
        status.textContent = (visibleCount
          ? "目前符合條件的建案共 " + visibleCount + " 個。"
          : "目前沒有符合條件的建案，請調整篩選或預算。") +
          (priceNote ? " " + priceNote : "");
        status.dataset.state = visibleCount ? "success" : "info";
      }
    }

    if (filterForm) {
      filterForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var values = new FormData(filterForm);
        activeFilters.region = String(values.get("region") || "");
        activeFilters.area = String(values.get("area") || "");
        activeFilters.price = String(values.get("price") || "");
        var budgetField = budgetForm && budgetForm.querySelector("[name='budget']");
        if (!budgetField || !budgetField.value.trim()) {
          activeFilters.budget = "";
        }
        updateList(false);
      });

      filterForm.addEventListener("reset", function () {
        window.setTimeout(function () {
          activeFilters = { region: "", area: "", price: "", budget: "" };
          if (budgetForm) {
            budgetForm.reset();
          }
          updateList(false);
        }, 0);
      });
    }

    if (budgetForm) {
      budgetForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var budgetField = budgetForm.querySelector("[name='budget']");
        var rawBudget = budgetField ? budgetField.value.trim() : "";
        var budget = Number(rawBudget);

        if (!rawBudget || !Number.isFinite(budget) || !Number.isInteger(budget) ||
            budget < 300 || budget > 100000) {
          if (status) {
            updateStatus(
              status,
              "預算輸入無效。請輸入 300 至 100,000 萬元之間的整數，再進行配對；目前篩選結果不變。",
              "error"
            );
          }
          if (budgetField) {
            budgetField.setAttribute("aria-invalid", "true");
            budgetField.focus();
          }
          return;
        }

        if (budgetField) {
          budgetField.removeAttribute("aria-invalid");
        }
        if (filterForm) {
          var filterValues = new FormData(filterForm);
          activeFilters.region = String(filterValues.get("region") || "");
          activeFilters.area = String(filterValues.get("area") || "");
          activeFilters.price = String(filterValues.get("price") || "");
        }
        activeFilters.budget = String(budget);
        updateList(false);
      });
    }

    if (budgetForm) {
      var budgetField = budgetForm.querySelector("[name='budget']");
      if (budgetField) {
        budgetField.addEventListener("input", function () {
          budgetField.removeAttribute("aria-invalid");
        });
      }
    }

    sortButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        sortOrder = button.dataset.sort;
        sortButtons.forEach(function (item) {
          item.setAttribute("aria-pressed", String(item === button));
        });
        updateList(true);
      });
    });

    updateList(false);
  }

  function initializeHomeParallax() {
    var hero = document.querySelector(".hero--home");
    var layers = hero ? hero.querySelectorAll("[data-parallax-speed]") : [];

    if (!hero || !layers.length || reducedMotion.matches ||
        !window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      return;
    }

    var pointerX = 0;
    var pointerY = 0;
    var frame = 0;

    function render() {
      frame = 0;
      var bounds = hero.getBoundingClientRect();
      var scrollOffset = Math.max(-0.5, Math.min(
        0.5,
        (window.innerHeight / 2 - (bounds.top + bounds.height / 2)) / window.innerHeight
      ));

      layers.forEach(function (layer) {
        var speed = Number(layer.dataset.parallaxSpeed);
        if (!Number.isFinite(speed)) {
          reportError("首頁視差", new Error("視差層速度不是有效數字。"));
          return;
        }

        var x = pointerX * speed;
        var y = pointerY * speed + scrollOffset * speed * 0.7;
        layer.style.setProperty("--parallax-x", x.toFixed(2) + "px");
        layer.style.setProperty("--parallax-y", y.toFixed(2) + "px");
      });
    }

    function scheduleRender() {
      if (!frame) {
        frame = window.requestAnimationFrame(render);
      }
    }

    hero.addEventListener("pointermove", function (event) {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") {
        return;
      }

      var bounds = hero.getBoundingClientRect();
      pointerX = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
      pointerY = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
      scheduleRender();
    });

    hero.addEventListener("pointerleave", function () {
      pointerX = 0;
      pointerY = 0;
      scheduleRender();
    });

    window.addEventListener("scroll", scheduleRender, { passive: true });
    window.addEventListener("resize", scheduleRender);

    addMediaQueryChangeListener(reducedMotion, function (event) {
      if (event.matches) {
        if (frame) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
        layers.forEach(function (layer) {
          layer.style.removeProperty("--parallax-x");
          layer.style.removeProperty("--parallax-y");
        });
      } else {
        scheduleRender();
      }
    });
  }

  function initializeProjectTheme() {
    var main = document.querySelector("[data-project-detail][data-theme]");
    var buttons = document.querySelectorAll("[data-theme-choice]");
    var status = document.querySelector("[data-theme-status]");

    if (!main || !buttons.length) {
      return;
    }

    function setTheme(theme) {
      if (theme !== "day" && theme !== "night") {
        reportError("日夜主題", new Error("收到不支援的主題值：" + theme));
        return;
      }

      main.dataset.theme = theme;
      buttons.forEach(function (button) {
        button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
      });
      updateStatus(
        status,
        theme === "night" ? "目前為都會夜景模式。" : "目前為明亮日間模式。",
        "success"
      );
    }

    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        setTheme(button.dataset.themeChoice);
      });
    });

    setTheme(main.dataset.theme || "day");
  }

  function initializeBuilder() {
    var form = document.querySelector("[data-builder-form]");
    if (!form) {
      return;
    }

    var steps = form.querySelectorAll("[data-builder-step]");
    var estimate = form.querySelector("[data-builder-estimate]");
    var status = form.querySelector("[data-builder-status]");

    if (steps.length !== 3 || !estimate || !status) {
      reportError("戶型組裝", new Error("組裝表單缺少步驟或狀態區。"));
      updateStatus(status, "組裝介面載入不完整，請重新整理頁面。", "error");
      return;
    }

    var layoutStep = steps[0];
    var parkingStep = steps[1];
    var finishStep = steps[2];
    var previousLayout = "";
    var previousParking = "";

    function selectedInput(name) {
      return form.querySelector("input[name='" + name + "']:checked");
    }

    function clearStep(step) {
      step.querySelectorAll("input[type='radio']").forEach(function (input) {
        input.checked = false;
      });
    }

    function readPrice(input, attribute) {
      var price = Number(input && input.dataset[attribute]);
      return Number.isFinite(price) && price >= 0 ? price : null;
    }

    function updateEstimate() {
      var layout = selectedInput("layout");
      var parking = selectedInput("parking");
      var finish = selectedInput("finish");

      if (!layout || !parking || !finish) {
        estimate.textContent = "完成三個步驟後，顯示預估總價與自備款。";
        if (layout && !parking) {
          updateStatus(status, "步驟 1 已完成，請繼續選擇車位需求。", "info");
        } else if (layout && parking && !finish) {
          updateStatus(status, "步驟 2 已完成，請繼續選擇裝潢方案。", "info");
        } else {
          updateStatus(status, "請依序完成三個選擇。金額僅供初步估算。", "info");
        }
        return null;
      }

      var basePrice = readPrice(layout, "basePrice");
      var parkingPrice = readPrice(parking, "addonPrice");
      var finishPrice = readPrice(finish, "addonPrice");

      if (basePrice === null || parkingPrice === null || finishPrice === null) {
        reportError("戶型組裝", new Error("選項缺少有效的示意金額。"));
        updateStatus(status, "目前無法計算價格，請重新選取方案或重新載入頁面。", "error");
        return null;
      }

      var totalPrice = basePrice + parkingPrice + finishPrice;
      var downPayment = Math.round(totalPrice * 0.2);
      estimate.textContent = "預估總價：" + formatCounter(totalPrice) +
        " 萬元；自備款試算（20%）：" + formatCounter(downPayment) + " 萬元。";
      updateStatus(status, "三個步驟已完成。以上為示意金額，非正式報價或貸款承諾。", "success");
      return { totalPrice: totalPrice, downPayment: downPayment };
    }

    form.addEventListener("change", function (event) {
      var input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== "radio" || !input.checked) {
        return;
      }

      if (input.name === "layout") {
        if (previousLayout && previousLayout !== input.value) {
          clearStep(parkingStep);
          clearStep(finishStep);
          previousParking = "";
          finishStep.disabled = true;
        }
        previousLayout = input.value;
        parkingStep.disabled = false;
      } else if (input.name === "parking") {
        if (previousParking && previousParking !== input.value) {
          clearStep(finishStep);
          finishStep.disabled = true;
        }
        previousParking = input.value;
        finishStep.disabled = false;
      }

      updateEstimate();
    });

    form.addEventListener("submit", function (event) {
      var missingInput = !selectedInput("layout")
        ? layoutStep.querySelector("input[type='radio']")
        : (!selectedInput("parking")
          ? parkingStep.querySelector("input[type='radio']")
          : (!selectedInput("finish") ? finishStep.querySelector("input[type='radio']") : null));

      if (missingInput) {
        event.preventDefault();
        updateStatus(status, "請依序完成步驟 1 房型、步驟 2 車位及步驟 3 裝潢方案，再繼續預約。", "error");
        missingInput.focus();
        return;
      }

      var estimateValues = updateEstimate();
      if (!estimateValues) {
        event.preventDefault();
        return;
      }

      event.preventDefault();
      var layout = selectedInput("layout");
      var parking = selectedInput("parking");
      var finish = selectedInput("finish");

      function getOptionLabel(input) {
        var label = input.closest("label");
        var strong = label ? label.querySelector("strong") : null;
        return strong ? strong.textContent.trim() : input.value;
      }

      var plan = [
        "戶型：" + getOptionLabel(layout),
        "車位：" + getOptionLabel(parking),
        "裝潢：" + getOptionLabel(finish),
        "預估總價：" + formatCounter(estimateValues.totalPrice) + " 萬元",
        "自備款試算：" + formatCounter(estimateValues.downPayment) + " 萬元"
      ].join("；");

      try {
        var destination = new URL(form.action, window.location.href);
        var projectField = form.querySelector("[name='project']");
        destination.searchParams.set("project", projectField ? projectField.value : "2");
        destination.searchParams.set("plan", plan);
        window.location.assign(destination.href);
      } catch (error) {
        reportError("戶型組裝預約導頁", error);
        updateStatus(status, "無法開啟預約頁面，請改用頁面上的預約賞屋連結。", "error");
      }
    });

    updateEstimate();
  }

  function initializeAmbientAudio() {
    var button = document.querySelector("[data-sound-toggle]");
    var status = document.querySelector("[data-sound-status]");
    if (!button) {
      return;
    }
    if (!status) {
      button.disabled = true;
      reportError("社區環境音", new Error("找不到環境音狀態訊息區。"));
      return;
    }

    var AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioContextConstructor !== "function") {
      button.disabled = true;
      updateStatus(status, "此瀏覽器不支援 Web Audio API，環境音無法播放。", "error");
      return;
    }

    var context = null;
    var noiseBuffer = null;
    var activeSource = null;
    var activeGain = null;
    var isStarting = false;
    var isPlaying = false;
    var startToken = 0;

    function setAudioState(playing, message, state) {
      isPlaying = playing;
      button.setAttribute("aria-checked", String(playing));
      button.textContent = playing ? "關閉社區環境音" : "開啟社區環境音";
      updateStatus(status, message, state);
    }

    function createAudioContext() {
      context = new AudioContextConstructor();
      var sampleRate = context.sampleRate;
      noiseBuffer = context.createBuffer(1, sampleRate * 3, sampleRate);
      var channel = noiseBuffer.getChannelData(0);
      for (var index = 0; index < channel.length; index += 1) {
        channel[index] = (Math.random() * 2 - 1) * 0.24;
      }
    }

    function failAudio(error) {
      isStarting = false;
      button.disabled = false;
      setAudioState(false, "環境音無法播放，請確認瀏覽器音訊權限後再試。", "error");
      reportError("社區環境音", error);
    }

    function startAudio() {
      if (isStarting || isPlaying) {
        return;
      }

      isStarting = true;
      button.disabled = true;
      updateStatus(status, "正在準備柔和的社區環境音…", "info");

      try {
        if (!context || context.state === "closed" || !noiseBuffer) {
          if (context && context.state !== "closed") {
            context.close().catch(function (error) {
              reportError("重建音訊資源", error);
            });
          }
          createAudioContext();
        }

        var thisToken = ++startToken;
        Promise.resolve(context.resume()).then(function () {
          if (thisToken !== startToken || !button.isConnected) {
            return;
          }

          var source;
          var filter;
          var gain;
          try {
            source = context.createBufferSource();
            filter = context.createBiquadFilter();
            gain = context.createGain();

            source.buffer = noiseBuffer;
            source.loop = true;
            filter.type = "lowpass";
            filter.frequency.setValueAtTime(520, context.currentTime);
            filter.Q.setValueAtTime(0.7, context.currentTime);
            gain.gain.setValueAtTime(0.0001, context.currentTime);
            gain.gain.linearRampToValueAtTime(0.035, context.currentTime + 0.6);
            source.connect(filter);
            filter.connect(gain);
            gain.connect(context.destination);
            source.addEventListener("ended", function () {
              source.disconnect();
              filter.disconnect();
              gain.disconnect();
              if (activeSource === source) {
                activeSource = null;
                activeGain = null;
                setAudioState(false, "目前靜音。點擊按鈕後才會開始播放。", "info");
              }
            }, { once: true });
            source.start();
          } catch (error) {
            if (source) {
              try {
                source.disconnect();
                if (source.buffer) {
                  source.stop();
                }
              } catch (cleanupError) {
                reportError("清理未啟動音訊", cleanupError);
              }
            }
            if (filter) {
              filter.disconnect();
            }
            if (gain) {
              gain.disconnect();
            }
            throw error;
          }

          activeSource = source;
          activeGain = gain;
          isStarting = false;
          button.disabled = false;
          setAudioState(true, "社區環境音播放中；再次點擊即可關閉。", "success");
        }).catch(function (error) {
          if (thisToken === startToken) {
            failAudio(error);
          }
        });
      } catch (error) {
        failAudio(error);
      }
    }

    function stopAudio() {
      startToken += 1;
      isStarting = false;
      button.disabled = false;

      if (activeSource && context) {
        var source = activeSource;
        var gain = activeGain;
        try {
          var stopAt = context.currentTime;
          if (gain) {
            gain.gain.cancelScheduledValues(stopAt);
            gain.gain.setValueAtTime(gain.gain.value, stopAt);
            gain.gain.linearRampToValueAtTime(0.0001, stopAt + 0.2);
          }
          source.stop(stopAt + 0.22);
        } catch (error) {
          reportError("關閉社區環境音", error);
        }
        activeSource = null;
        activeGain = null;
      }

      setAudioState(false, "目前靜音。點擊按鈕後才會開始播放。", "info");
    }

    button.addEventListener("click", function () {
      if (isPlaying || isStarting) {
        stopAudio();
      } else {
        startAudio();
      }
    });

    window.addEventListener("pagehide", function () {
      startToken += 1;
      if (activeSource) {
        try {
          activeSource.stop();
        } catch (error) {
          reportError("停止離頁音訊", error);
        }
      }
      if (context && context.state !== "closed") {
        context.close().catch(function (error) {
          reportError("關閉音訊資源", error);
        });
      }
    });
  }

  function initializeParticleCanvas() {
    var canvas = document.querySelector("[data-particle-canvas]");
    var button = document.querySelector("[data-particle-toggle]");
    var status = document.querySelector("[data-particle-status]");
    if (!canvas || !button || !status) {
      return;
    }

    var context;
    try {
      context = canvas.getContext("2d");
    } catch (error) {
      reportError("工法粒子畫布", error);
    }

    if (!context) {
      button.disabled = true;
      updateStatus(status, "此瀏覽器無法建立 Canvas 2D 畫布，背景動態已停用。", "error");
      return;
    }

    var particles = [];
    var width = 1;
    var height = 1;
    var frame = 0;
    var paused = reducedMotion.matches;
    var failed = false;

    function resizeCanvas() {
      var bounds = canvas.getBoundingClientRect();
      var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      if (!particles.length) {
        for (var index = 0; index < 36; index += 1) {
          particles.push({
            x: Math.random(),
            y: Math.random(),
            radius: 1.2 + Math.random() * 2.2,
            vx: 0.0003 + Math.random() * 0.0011,
            vy: (Math.random() - 0.5) * 0.0009
          });
        }
      }
    }

    function drawFrame(shouldMove) {
      context.clearRect(0, 0, width, height);
      particles.forEach(function (particle, index) {
        if (shouldMove) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (particle.x > 1) {
            particle.x = 0;
            particle.y = Math.random();
          }
          if (particle.y < 0 || particle.y > 1) {
            particle.vy *= -1;
            particle.y = Math.max(0, Math.min(1, particle.y));
          }
        }

        var x = particle.x * width;
        var y = particle.y * height;
        context.beginPath();
        context.arc(x, y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = index % 5 === 0 ? "rgba(230, 0, 18, 0.52)" : "rgba(17, 17, 17, 0.34)";
        context.fill();

        for (var nextIndex = index + 1; nextIndex < particles.length; nextIndex += 1) {
          var next = particles[nextIndex];
          var nextX = next.x * width;
          var nextY = next.y * height;
          var distance = Math.hypot(x - nextX, y - nextY);
          if (distance < 84) {
            context.beginPath();
            context.moveTo(x, y);
            context.lineTo(nextX, nextY);
            context.strokeStyle = "rgba(17, 17, 17, " + (0.13 * (1 - distance / 84)) + ")";
            context.stroke();
          }
        }
      });
    }

    function stopAnimation() {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    }

    function animate() {
      frame = 0;
      if (paused || document.hidden || failed) {
        return;
      }

      try {
        drawFrame(true);
        frame = window.requestAnimationFrame(animate);
      } catch (error) {
        failed = true;
        stopAnimation();
        button.disabled = true;
        updateStatus(status, "粒子背景繪製失敗，已停止動態效果。", "error");
        reportError("工法粒子畫布", error);
      }
    }

    function updateMotionPreference(event) {
      if (event.matches) {
        paused = true;
        stopAnimation();
        drawFrame(false);
        button.disabled = true;
        button.setAttribute("aria-pressed", "true");
        button.textContent = "已依低動態偏好停用";
        updateStatus(status, "已依系統減少動態設定顯示靜態粒子。", "info");
      } else {
        paused = false;
        button.disabled = false;
        button.setAttribute("aria-pressed", "false");
        button.textContent = "暫停背景動態";
        updateStatus(status, "幾何粒子背景動態播放中。", "success");
        if (!document.hidden && !frame) {
          frame = window.requestAnimationFrame(animate);
        }
      }
    }

    function setPaused(nextPaused) {
      paused = nextPaused;
      button.setAttribute("aria-pressed", String(paused));
      button.textContent = paused ? "繼續背景動態" : "暫停背景動態";

      if (paused) {
        stopAnimation();
        drawFrame(false);
        updateStatus(status, "背景粒子已暫停。", "info");
      } else {
        updateStatus(status, "幾何粒子背景動態播放中。", "success");
        if (!document.hidden && !frame) {
          frame = window.requestAnimationFrame(animate);
        }
      }
    }

    try {
      resizeCanvas();
      drawFrame(false);
    } catch (error) {
      failed = true;
      button.disabled = true;
      updateStatus(status, "粒子背景初始化失敗，已停用動態效果。", "error");
      reportError("工法粒子畫布", error);
      return;
    }

    button.addEventListener("click", function () {
      if (!reducedMotion.matches && !failed) {
        setPaused(!paused);
      }
    });
    window.addEventListener("resize", function () {
      try {
        resizeCanvas();
        drawFrame(false);
      } catch (error) {
        failed = true;
        stopAnimation();
        button.disabled = true;
        updateStatus(status, "畫布調整失敗，背景動態已停止。", "error");
        reportError("調整工法粒子畫布", error);
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopAnimation();
      } else if (!paused && !reducedMotion.matches && !failed && !frame) {
        frame = window.requestAnimationFrame(animate);
      }
    });
    addMediaQueryChangeListener(reducedMotion, updateMotionPreference);
    updateMotionPreference(reducedMotion);
  }

  function initializeHomeIntro() {
    var hero = document.querySelector(".hero--home");

    if (!hero || reducedMotion.matches) {
      return;
    }

    var timeline = hero.querySelectorAll(
      ".hero__content .eyebrow, .hero__content h1, .hero__lead, .hero__actions, .hero__note, .hero__art"
    );

    // 動畫速度：每個開場項目錯開 150ms，單項動作 620ms。
    window.requestAnimationFrame(function () {
      timeline.forEach(function (element, index) {
        animateElement(element, [
          { opacity: 0, transform: "translateY(22px)" },
          { opacity: 1, transform: "translateY(0)" }
        ], {
          duration: 620,
          delay: index * 150,
          easing: "cubic-bezier(0.2, 0.7, 0.25, 1)",
          fill: "both"
        });
      });
    });
  }

  function initializeScrollReveals() {
    var targets = document.querySelectorAll(
      ".project-card, .service-card, .amenity-card, .life-card, .craft-card, .partnership-grid article"
    );

    if (!targets.length) {
      return;
    }

    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      targets.forEach(function (target) {
        target.classList.add("is-visible");
      });
      return;
    }

    targets.forEach(function (target, index) {
      target.classList.add("reveal-pending");
      target.style.setProperty("--reveal-delay", Math.min(index % 4, 3) * 70 + "ms");
    });

    // 觸發門檻：卡片至少 15% 進入視窗後顯示，並只觀察一次。
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.15) {
          return;
        }

        entry.target.classList.remove("reveal-pending");
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.15 });

    targets.forEach(function (target) {
      observer.observe(target);
    });
  }

  function formatCounter(value) {
    return new Intl.NumberFormat("zh-TW").format(value);
  }

  function setCounterValue(element, value) {
    var numberText = formatCounter(value);
    var suffix = element.querySelector("[data-counter-suffix]");
    var textNode = Array.prototype.find.call(element.childNodes, function (node) {
      return node.nodeType === Node.TEXT_NODE;
    });

    if (textNode) {
      textNode.nodeValue = numberText;
    } else {
      element.insertBefore(document.createTextNode(numberText), suffix || null);
    }
  }

  function animateCounter(element) {
    var previousFrame = counterFrames.get(element);
    if (previousFrame) {
      window.cancelAnimationFrame(previousFrame);
      counterFrames.delete(element);
    }

    var target = Number(element.dataset.counter);
    if (!Number.isFinite(target)) {
      return;
    }

    if (reducedMotion.matches) {
      setCounterValue(element, target);
      return;
    }

    var startTime = null;
    // 動畫速度：數字計數預設 1,250ms，可在此調整。
    var duration = 1250;

    function tick(timestamp) {
      if (startTime === null) {
        startTime = timestamp;
      }
      var progress = Math.min(1, (timestamp - startTime) / duration);
      var easedProgress = 1 - Math.pow(1 - progress, 3);
      setCounterValue(element, Math.round(target * easedProgress));

      if (progress < 1) {
        counterFrames.set(element, window.requestAnimationFrame(tick));
      } else {
        counterFrames.delete(element);
      }
    }

    counterFrames.set(element, window.requestAnimationFrame(tick));
  }

  function initializeCounters() {
    var counters = document.querySelectorAll("[data-counter]");

    if (!counters.length) {
      return;
    }

    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      counters.forEach(function (counter) {
        setCounterValue(counter, Number(counter.dataset.counter));
      });
      return;
    }

    // 觸發門檻：數據區塊 15% 進入視窗後開始計數。
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.15) {
          return;
        }
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.15 });

    counters.forEach(function (counter) {
      observer.observe(counter);
    });
  }

  function initializeProjectDialogs() {
    var openers = document.querySelectorAll("[data-dialog-open]");

    openers.forEach(function (opener) {
      opener.addEventListener("click", function () {
        var dialog = document.getElementById(opener.dataset.dialogOpen);

        if (!dialog) {
          return;
        }

        if (opener.dataset.dialogHeading) {
          dialog.querySelector("[data-dialog-title]").textContent = opener.dataset.dialogHeading;
        }
        if (opener.dataset.dialogCopy) {
          dialog.querySelector("[data-dialog-copy]").textContent = opener.dataset.dialogCopy;
        }

        dialogOpeners.set(dialog, opener);
        dialogsClosing.delete(dialog);

        if (!dialog.open) {
          dialog.showModal();
        }

        var content = dialog.querySelector(".detail-dialog__content");
        animateElement(content, [
          { opacity: 0, transform: "translateY(14px) scale(0.98)" },
          { opacity: 1, transform: "translateY(0) scale(1)" }
        ], {
          duration: 240,
          easing: "cubic-bezier(0.2, 0.75, 0.25, 1)"
        });

        var closeButton = dialog.querySelector("[data-dialog-close]");
        if (closeButton) {
          closeButton.focus();
        }
      });
    });

    document.querySelectorAll("dialog.detail-dialog").forEach(function (dialog) {
      function closeDialog() {
        if (!dialog.open || dialogsClosing.has(dialog)) {
          return;
        }

        dialogsClosing.add(dialog);
        var content = dialog.querySelector(".detail-dialog__content");

        animateElement(content, [
          { opacity: 1, transform: "translateY(0) scale(1)" },
          { opacity: 0, transform: "translateY(8px) scale(0.99)" }
        ], {
          duration: 180,
          easing: "ease-in"
        }, function () {
          if (dialog.open && dialogsClosing.has(dialog)) {
            dialog.close();
          }
        });
      }

      dialog.querySelectorAll("[data-dialog-close]").forEach(function (button) {
        button.addEventListener("click", closeDialog);
      });

      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) {
          closeDialog();
        }
      });

      dialog.addEventListener("cancel", function (event) {
        event.preventDefault();
        closeDialog();
      });

      dialog.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeDialog();
        }
      });

      dialog.addEventListener("close", function () {
        dialogsClosing.delete(dialog);
        cancelAnimation(dialog.querySelector(".detail-dialog__content"));
        var opener = dialogOpeners.get(dialog);
        if (opener && opener.isConnected) {
          opener.focus();
        }
      });
    });
  }

  function initializeRouteDrawing() {
    var route = document.querySelector(".route-path");

    if (!route || typeof route.getTotalLength !== "function") {
      return;
    }

    var length = route.getTotalLength();
    route.style.strokeDasharray = String(length);
    route.style.strokeDashoffset = reducedMotion.matches ? "0" : String(length);

    if (reducedMotion.matches || !("IntersectionObserver" in window)) {
      route.style.strokeDashoffset = "0";
      return;
    }

    // 觸發門檻：路線圖 15% 進入視窗後開始描線。
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.15) {
          return;
        }

        // 動畫速度：路線描線預設 1,400ms。
        animateElement(route, [
          { strokeDashoffset: String(length) },
          { strokeDashoffset: "0" }
        ], {
          duration: 1400,
          easing: "ease-in-out",
          fill: "forwards"
        });
        observer.unobserve(route);
      });
    }, { threshold: 0.15 });

    observer.observe(route);
  }

  function initializeChapterNavigation() {
    var cards = document.querySelectorAll(".life-card[id]");
    var links = document.querySelectorAll("[data-life-link]");

    if (!cards.length || !links.length) {
      return;
    }

    function setCurrentChapter(id) {
      links.forEach(function (link) {
        if (link.dataset.lifeLink === id) {
          link.setAttribute("aria-current", "location");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    links.forEach(function (link) {
      link.addEventListener("click", function () {
        setCurrentChapter(link.dataset.lifeLink);
      });
    });

    if (!("IntersectionObserver" in window)) {
      return;
    }

    // 觸發門檻：章節進入畫面中央的觀察區後更新導覽高亮。
    var observer = new IntersectionObserver(function (entries) {
      var visibleEntries = entries.filter(function (entry) {
        return entry.isIntersecting && entry.intersectionRatio >= 0.15;
      });

      if (!visibleEntries.length) {
        return;
      }

      visibleEntries.sort(function (first, second) {
        var firstCenter = first.boundingClientRect.top + first.boundingClientRect.height / 2;
        var secondCenter = second.boundingClientRect.top + second.boundingClientRect.height / 2;
        return Math.abs(firstCenter - window.innerHeight / 2) -
          Math.abs(secondCenter - window.innerHeight / 2);
      });

      setCurrentChapter(visibleEntries[0].target.id);
    }, {
      rootMargin: "-25% 0px -25% 0px",
      threshold: 0.15
    });

    cards.forEach(function (card) {
      observer.observe(card);
    });
  }

  function initializePageProgress() {
    var progress = document.querySelector("[data-page-progress]");
    var fill = document.querySelector("[data-page-progress-fill]");
    var localProgress = document.querySelector("[data-reading-progress]");
    var localLabel = document.querySelector("[data-reading-label]");
    var craftSection = document.querySelector(".craft-section");
    var frame = 0;

    if (!progress || !fill) {
      return;
    }

    function update() {
      frame = 0;
      var scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      var pagePercent = scrollableHeight > 0
        ? Math.max(0, Math.min(100, Math.round((window.scrollY / scrollableHeight) * 100)))
        : 0;

      fill.style.width = pagePercent + "%";
      progress.setAttribute("aria-valuenow", String(pagePercent));

      if (craftSection && localProgress && localLabel) {
        var bounds = craftSection.getBoundingClientRect();
        var sectionTravel = craftSection.offsetHeight - window.innerHeight;
        var sectionPercent = sectionTravel <= 0
          ? 100
          : Math.max(0, Math.min(100, Math.round((-bounds.top / sectionTravel) * 100)));

        localProgress.style.width = sectionPercent + "%";
        localLabel.textContent = sectionPercent + "%";
      }
    }

    function scheduleUpdate() {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    }

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    update();
  }

  function initializeFooterEmphasis() {
    var actionSection = document.querySelector(".closing-cta--contact");

    if (!actionSection || !("IntersectionObserver" in window)) {
      return;
    }

    // 觸發門檻：頁尾行動區 20% 進入視窗時切換品牌強調色。
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        actionSection.classList.toggle(
          "is-emphasized",
          entry.isIntersecting && entry.intersectionRatio >= 0.2
        );
      });
    }, { threshold: 0.2 });

    observer.observe(actionSection);
  }

  function initializeCollection() {
    var form = document.querySelector("[data-collection-form]");
    var list = document.querySelector("[data-collection-list]");
    var status = document.querySelector("[data-collection-status]");
    var undo = document.querySelector("[data-collection-undo]");
    var redo = document.querySelector("[data-collection-redo]");
    var bookingLink = document.querySelector("[data-collection-booking]");

    if (!form || !list || !status || !undo || !redo) {
      return;
    }

    var layoutField = form.querySelector("#collection-layout");
    var parkingField = form.querySelector("#collection-parking");
    if (!layoutField || !parkingField) {
      reportError("賞屋組合清單", new Error("表單缺少戶型或車位欄位。"));
      updateStatus(status, "收藏表單載入不完整，請重新整理頁面。", "error");
      return;
    }

    var storageKey = "hz-project-5-collection";
    var history = [[]];
    var historyIndex = 0;
    var announcement = "";
    var storageWarning = "";

    function isAllowedValue(field, value) {
      return value !== "" && Array.prototype.some.call(field.options, function (option) {
        return option.value === value;
      });
    }

    function isValidSnapshot(snapshot) {
      return Array.isArray(snapshot) && snapshot.every(function (item) {
        return item && typeof item.layout === "string" &&
          typeof item.parking === "string" &&
          isAllowedValue(layoutField, item.layout) &&
          isAllowedValue(parkingField, item.parking);
      });
    }

    function restoreHistory() {
      var stored;
      try {
        stored = window.localStorage.getItem(storageKey);
      } catch (error) {
        storageWarning = "瀏覽器無法讀取本機清單，這次操作只會保留在目前頁面。";
        reportError("賞屋組合清單本機讀取", error);
        return;
      }

      if (!stored) {
        return;
      }

      try {
        var savedState = JSON.parse(stored);
        var validHistory = savedState && savedState.version === 1 &&
          Array.isArray(savedState.history) && savedState.history.length > 0 &&
          Number.isInteger(savedState.historyIndex) &&
          savedState.historyIndex >= 0 &&
          savedState.historyIndex < savedState.history.length &&
          savedState.history.every(isValidSnapshot);

        if (!validHistory) {
          throw new Error("本機賞屋清單資料格式無效。");
        }

        history = savedState.history.map(function (snapshot) {
          return snapshot.map(function (item) {
            return { layout: item.layout, parking: item.parking };
          });
        });
        historyIndex = savedState.historyIndex;
        if (history[historyIndex].length) {
          announcement = "已從本機還原 " + history[historyIndex].length + " 個賞屋組合。";
        }
      } catch (error) {
        storageWarning = "無法還原先前的收藏資料；本次將從空清單開始。";
        reportError("賞屋組合清單本機資料", error);
      }
    }

    function persistHistory() {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({
          version: 1,
          history: history,
          historyIndex: historyIndex
        }));
        storageWarning = "";
      } catch (error) {
        storageWarning = "本機儲存失敗，重新整理後清單可能遺失。";
        reportError("賞屋組合清單本機儲存", error);
      }
    }

    function render() {
      var items = history[historyIndex];
      list.replaceChildren();

      items.forEach(function (item, index) {
        var row = document.createElement("li");
        var label = document.createElement("span");
        var remove = document.createElement("button");

        label.textContent = item.layout + "｜" + item.parking;
        remove.type = "button";
        remove.textContent = "移除此項";
        remove.setAttribute("aria-label", "移除 " + item.layout + " 收藏");
        remove.addEventListener("click", function () {
          var next = history[historyIndex].slice();
          next.splice(index, 1);
          save(next, "已移除 " + item.layout + " 的收藏項目。");
        });
        row.append(label, remove);
        list.append(row);
      });

      status.textContent = items.length
        ? (announcement || "已收藏 " + items.length + " 個戶型提案。")
        : (announcement || "清單尚未加入項目。");
      if (storageWarning) {
        status.textContent += " " + storageWarning;
      }
      status.dataset.state = storageWarning ? "error" : (announcement ? "success" : "info");
      undo.disabled = historyIndex === 0;
      redo.disabled = historyIndex === history.length - 1;

      if (bookingLink) {
        var destination = new URL("contact.html", window.location.href);
        destination.searchParams.set("project", "5");
        if (items.length) {
          var summary = items.map(function (item) {
            return item.layout + "｜" + item.parking;
          }).join("；");
          destination.searchParams.set("plan", "拾光城賞屋組合：" + summary);
        }
        bookingLink.href = destination.href;
        bookingLink.textContent = items.length ? "帶入收藏組合預約" : "預約拾光城";
      }
    }

    function save(items, message) {
      history = history.slice(0, historyIndex + 1);
      history.push(items.map(function (item) {
        return { layout: item.layout, parking: item.parking };
      }));
      historyIndex += 1;
      announcement = message || "";
      persistHistory();
      render();
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var missingField = !layoutField.value
        ? layoutField
        : (!parkingField.value ? parkingField : null);
      if (missingField) {
        missingField.setAttribute("aria-invalid", "true");
        missingField.focus();
        announcement = "";
        updateStatus(status, "請先選擇戶型與車位需求，再加入收藏。", "error");
        return;
      }

      var next = history[historyIndex].slice();
      next.push({ layout: layoutField.value, parking: parkingField.value });
      save(next, "已加入 " + layoutField.value + "、" + parkingField.value + " 的賞屋組合。");
      form.reset();
    });

    undo.addEventListener("click", function () {
      if (historyIndex > 0) {
        historyIndex -= 1;
        announcement = "已復原上一步，清單目前有 " + history[historyIndex].length + " 個組合。";
        persistHistory();
        render();
      }
    });

    redo.addEventListener("click", function () {
      if (historyIndex < history.length - 1) {
        historyIndex += 1;
        announcement = "已重做上一步，清單目前有 " + history[historyIndex].length + " 個組合。";
        persistHistory();
        render();
      }
    });

    form.querySelectorAll("select").forEach(function (field) {
      field.addEventListener("change", function () {
        field.removeAttribute("aria-invalid");
      });
    });

    restoreHistory();
    render();
  }

  function initializeContactProject() {
    var select = document.querySelector("#visitor-project");
    var messageField = document.querySelector("#visitor-message");
    var params = new URLSearchParams(window.location.search);
    var project = params.get("project");
    var plan = params.get("plan");

    if (select && project && Array.prototype.some.call(select.options, function (option) {
      return option.value === project;
    })) {
      select.value = project;
    }

    if (messageField && plan) {
      var safePlan = plan.trim().slice(0, 1000);
      if (safePlan && messageField.value.indexOf(safePlan) === -1) {
        messageField.value = messageField.value.trim()
          ? messageField.value.trim() + "\n" + safePlan
          : safePlan;
      }
    }
  }

  function initializeSafely(name, initializer) {
    try {
      initializer();
    } catch (error) {
      reportError(name, error);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    [
      ["導覽列", initializeNavigation],
      ["建案清單", renderProjectLists],
      ["建案資料", renderProjectDetails],
      ["首頁開場", initializeHomeIntro],
      ["首頁視差", initializeHomeParallax],
      ["卡片捲動顯示", initializeScrollReveals],
      ["首頁數字計數", initializeCounters],
      ["建案篩選與排序", initializeProjectFilters],
      ["日夜主題", initializeProjectTheme],
      ["建案詳情彈窗", initializeProjectDialogs],
      ["戶型與車位組裝", initializeBuilder],
      ["社區環境音", initializeAmbientAudio],
      ["工法粒子背景", initializeParticleCanvas],
      ["SVG 路線圖", initializeRouteDrawing],
      ["生活章節導覽", initializeChapterNavigation],
      ["閱讀進度", initializePageProgress],
      ["頁尾行動區", initializeFooterEmphasis],
      ["賞屋組合清單", initializeCollection],
      ["預約表單驗證", initializeBookingForm],
      ["預約建案帶入", initializeContactProject]
    ].forEach(function (entry) {
      initializeSafely(entry[0], entry[1]);
    });
  });
})();
