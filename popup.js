document.addEventListener("DOMContentLoaded", async () => {
  const apiKeyInput = document.getElementById("apiKey");
  const saveBtn = document.getElementById("saveApiKey");
  const deleteBtn = document.getElementById("deleteApiKey");
  const form = document.getElementById("apiForm");
  const results = document.getElementById("results");
  const toggle = document.getElementById("themeToggle");

  // Theme toggle
  const currentTheme = localStorage.getItem("theme") || "dark";
  document.body.classList.toggle("light", currentTheme === "light");
  toggle.checked = currentTheme === "light";
  toggle.addEventListener("change", () => {
    const theme = toggle.checked ? "light" : "dark";
    localStorage.setItem("theme", theme);
    document.body.classList.toggle("light", theme === "light");
  });

  chrome.storage.local.get(["apiKey"], async (result) => {
    const hasKey = Boolean(result.apiKey);
    form.style.display = hasKey ? "none" : "block";
    deleteBtn.style.display = hasKey ? "inline-block" : "none";

    if (hasKey) {
      try {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        const url = new URL(tab.url);
        const playlistId = url.searchParams.get("list");

        if (!playlistId) {
          results.innerHTML = `<p class="error">Not a valid playlist URL.</p>`;
          return;
        }

        const videoIds = await fetchPlaylistVideoIds(playlistId, result.apiKey);
        const durations = await fetchDurations(videoIds, result.apiKey);
        const totalSeconds = durations.reduce(
          (sum, iso) => sum + ISO8601toSeconds(iso),
          0
        );
        const avgSeconds = Math.floor(totalSeconds / videoIds.length);

        const speeds = [1, 1.25, 1.5, 1.75, 2];
        let html = `<p><strong>Total Videos:</strong> ${videoIds.length}</p>`;
        html += `<p><strong>Avg Duration:</strong> ${formatTime(
          avgSeconds
        )}</p>`;
        html += `<p><strong>Total (1x):</strong> ${formatTime(
          totalSeconds
        )}</p>`;
        for (const speed of speeds) {
          if (speed === 1) continue;
          html += `<p><strong>${speed}x:</strong> ${formatTime(
            totalSeconds / speed
          )}</p>`;
        }
        results.innerHTML = html;
      } catch (error) {
        results.innerHTML = `<p class="error">Error fetching data. Check your API key or connection.</p>`;
      }
    }
  });

  saveBtn.addEventListener("click", () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) return alert("Enter a valid API key");
    chrome.storage.local.set({ apiKey }, () => location.reload());
  });

  deleteBtn.addEventListener("click", () => {
    chrome.storage.local.remove("apiKey", () => location.reload());
  });
});

async function fetchPlaylistVideoIds(playlistId, apiKey) {
  let nextPageToken = "";
  let videoIds = [];

  do {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${playlistId}&pageToken=${nextPageToken}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Playlist API error");
    const data = await res.json();
    videoIds.push(...data.items.map((item) => item.contentDetails.videoId));
    nextPageToken = data.nextPageToken || "";
  } while (nextPageToken);

  return videoIds;
}

async function fetchDurations(videoIds, apiKey) {
  const durations = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const ids = videoIds.slice(i, i + 50).join(",");
    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${ids}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Videos API error");
    const data = await res.json();
    durations.push(...data.items.map((item) => item.contentDetails.duration));
  }
  return durations;
}

function ISO8601toSeconds(iso) {
  const regex = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/;
  const match = iso.match(regex);

  if (!match) return 0;

  const hours = parseInt(match[1] || "0", 10);
  const minutes = parseInt(match[2] || "0", 10);
  const seconds = parseInt(match[3] || "0", 10);

  return hours * 3600 + minutes * 60 + seconds;
}

function formatTime(totalSeconds) {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${hrs}h ${mins}m ${secs}s`;
}
