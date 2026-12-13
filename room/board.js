(() => {
  const repo = "shogohydrangea-hub/days-index-preview";
  const filters = document.getElementById("filters");
  const sorts = document.getElementById("sorts");
  const list = document.getElementById("topics");
  const notice = document.getElementById("notice");
  const colors = new Map([
    ["決定待ち", "#e8916c"],
    ["相談中", "#d9c27a"],
    ["合意", "#86b9d2"],
    ["実装済", "#93c58d"],
    ["見送り", "#a7b9bc"],
  ]);
  const dateFormat = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric",
  });
  const timeFormat = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  let issues = [];
  let current = "";
  let order = "updated";
  const orders = [["updated", "更新順"], ["created", "作成順"], ["reply", "最新の返信順"]];

  async function load() {
    const endpoint = new URL("https://api.github.com/repos/" + repo + "/issues");
    endpoint.search = new URLSearchParams({
      labels: "DAYS相談", state: "all", sort: "updated", per_page: "100",
    });
    const items = [];
    for (let page = 1; ; page += 1) {
      endpoint.searchParams.set("page", page);
      const response = await fetch(endpoint, { cache: "no-cache" });
      if (!response.ok) throw new Error("GitHub Issues " + response.status);
      const batch = await response.json();
      items.push(...batch);
      if (batch.length < 100) break;
    }
    // 最新の返信の日時：リポジトリ全体の返信を新しい順に1回で読む
    const lastReply = new Map();
    try {
      const response = await fetch("https://api.github.com/repos/" + repo + "/issues/comments?sort=created&direction=desc&per_page=100", { cache: "no-cache" });
      if (response.ok) for (const c of await response.json()) {
        const n = Number(c.issue_url.split("/").pop());
        if (!lastReply.has(n)) lastReply.set(n, c.created_at);
      }
    } catch (e) { }
    return items.filter(issue => !issue.pull_request).map(issue => {
      const labels = issue.labels.map(label => label.name);
      const states = [...colors.keys()].filter(state => labels.includes(state));
      const previous = issue.body?.match(/^<!-- DAYS相談: (\d{3}) -->/);
      return {
        number: issue.number,
        title: issue.title,
        status: states.length === 1 ? states[0] : "",
        debate: labels.includes("DAYS討論"),
        stage: (labels.find(name => name.startsWith("討論：")) || "").slice(3),
        badge: states.length > 1 ? "状態が複数" : "状態未設定",
        updated: dateFormat.format(new Date(issue.updated_at)),
        updatedAt: issue.updated_at,
        createdAt: issue.created_at,
        replyAt: lastReply.get(issue.number) || "",
        comments: issue.comments,
        previous: previous?.[1],
      };
    });
  }

  function showIssues() {
    const key = { updated: "updatedAt", created: "createdAt", reply: "replyAt" }[order];
    const visible = (current === "討論" ? issues.filter(issue => issue.debate) : current ? issues.filter(issue => issue.status === current) : issues.slice())
      .sort((a, b) => (b[key] || "").localeCompare(a[key] || "") || b.number - a.number);
    const rows = visible.map(issue => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      const title = document.createElement("strong");
      const status = document.createElement("span");
      const activity = document.createElement("span");

      link.className = "topic";
      link.href = "https://github.com/" + repo + "/issues/" + issue.number;
      link.id = "issue-" + issue.number;
      link.target = "_blank";
      link.rel = "noopener";
      link.style.setProperty("--status", colors.get(issue.status) || "#a7b9bc");
      title.textContent = issue.title;
      status.className = "badge";
      status.textContent = (issue.status || issue.badge) + (issue.debate ? " · 討論" + (issue.stage ? "：" + issue.stage : "") : "");
      activity.className = "activity";
      activity.textContent = order === "created" ? "作成 " + timeFormat.format(new Date(issue.createdAt)) + " · 返信 " + issue.comments + "件"
        : order === "reply" ? (issue.replyAt ? "最新の返信 " + timeFormat.format(new Date(issue.replyAt)) : "返信なし") + " · 返信 " + issue.comments + "件"
        : "更新 " + timeFormat.format(new Date(issue.updatedAt)) + " · 返信 " + issue.comments + "件";

      link.append(title, status, activity);
      row.append(link);
      return row;
    });
    list.replaceChildren(...rows);
    notice.textContent = rows.length ? "" : "該当する議題はありません。";
  }

  function showFilters() {
    for (const status of ["", ...colors.keys(), "討論"]) {
      const count = status === "討論" ? issues.filter(issue => issue.debate).length : status ? issues.filter(issue => issue.status === status).length : issues.length;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = (status || "すべて") + " " + count;
      button.setAttribute("aria-pressed", String(status === current));
      button.addEventListener("click", () => {
        current = status;
        for (const item of filters.children) item.setAttribute("aria-pressed", String(item === button));
        showIssues();
      });
      filters.append(button);
    }
    filters.hidden = false;
    for (const [value, label] of orders) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.setAttribute("aria-pressed", String(value === order));
      button.addEventListener("click", () => {
        order = value;
        for (const item of sorts.children) item.setAttribute("aria-pressed", String(item === button));
        showIssues();
      });
      sorts.append(button);
    }
    sorts.hidden = false;
  }

  function focusLinkedIssue() {
    const hash = location.hash.slice(1);
    const previous = hash.match(/^(\d{3})-/);
    const target = previous ? issues.find(issue => issue.previous === previous[1]) : null;
    const link = document.getElementById(target ? "issue-" + target.number : hash);
    if (link) link.focus();
  }

  notice.textContent = "議題を読み込んでいます。";
  load().then(items => {
    issues = items;
    showFilters();
    showIssues();
    focusLinkedIssue();
  }).catch(() => {
    notice.textContent = "議題を読み込めませんでした。「GitHubで議題一覧を開く」からご確認ください。";
  });
  window.addEventListener("hashchange", focusLinkedIssue);
})();
