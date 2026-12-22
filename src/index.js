require("dotenv").config();          // load .env
const path = require("path");
const express = require("express");
const axios = require("axios");      // for API calls
const { parseArmyLink } = require("clashofclans.js");

const app = express();
const COC_API_BASE_URL = process.env.CLASH_API_BASE_URL || "https://cocproxy.royaleapi.dev/v1";

app.use(express.static(path.join(__dirname, "../public")));
app.use(express.json());

// fetch clan members
app.get("/clan-members", async (req, res) => {
  const { clanTag } = req.query;

  if (!clanTag) {
    return res.status(400).json({ message: "clanTag is required" });
  }

  const encodedClanTag = `%23${clanTag.replace(/^#/, "")}`;

  try {
    const response = await axios.get(
      `${COC_API_BASE_URL}/clans/${encodedClanTag}/members`,
      {
        headers: {
          Authorization: `Bearer ${process.env.CLASH_API_TOKEN}`,
          Accept: "application/json",
        },
        timeout: 8000,
      }
    );

    const members = response.data.items.map(m => ({
      tag: m.tag,
      name: m.name,
      role: m.role,
      townHallLevel: m.townHallLevel,
      trophies: m.trophies,
    }));

    res.json(members);
  } catch (error) {
    res.status(500).json({
      message: "Error fetching clan members",
      error: error.response?.data || error.message,
    });
  }
});

// fetch lifetime war stars from every clan member's profile
app.get("/clan-war-members", async (req, res) => {
  const { clanTag } = req.query;

  if (!clanTag) {
    return res.status(400).json({ message: "clanTag is required" });
  }

  const encodedClanTag = `%23${clanTag.replace(/^#/, "")}`;
  const headers = {
    Authorization: `Bearer ${process.env.CLASH_API_TOKEN}`,
    Accept: "application/json",
  };

  try {
    const [clanResponse, membersResponse] = await Promise.all([
      axios.get(`${COC_API_BASE_URL}/clans/${encodedClanTag}`, { headers, timeout: 8000 }),
      axios.get(`${COC_API_BASE_URL}/clans/${encodedClanTag}/members`, { headers, timeout: 8000 }),
    ]);

    const members = await Promise.all(membersResponse.data.items.map(async (member) => {
      const encodedPlayerTag = `%23${member.tag.replace(/^#/, "")}`;
      try {
        const profileResponse = await axios.get(
          `${COC_API_BASE_URL}/players/${encodedPlayerTag}`,
          { headers, timeout: 8000 }
        );

        return {
          tag: member.tag,
          name: member.name,
          role: member.role,
          townHallLevel: member.townHallLevel,
          trophies: member.trophies,
          warStars: profileResponse.data.warStars || 0,
        };
      } catch (err) {
        // If an individual player profile fails or times out, don't crash the whole clan response
        return {
          tag: member.tag,
          name: member.name,
          role: member.role,
          townHallLevel: member.townHallLevel,
          trophies: member.trophies,
          warStars: 0,
        };
      }
    }));

    res.json({
      clan: {
        name: clanResponse.data.name,
        tag: clanResponse.data.tag,
      },
      members,
    });
  } catch (error) {
    res.status(500).json({
      message: "Error fetching member profiles",
      error: error.response?.data || error.message,
    });
  }
});

app.post("/armyparser", (req, res) => {
  const armyLink = req.body?.armyLink;

  if (typeof armyLink !== "string" || !armyLink.trim()) {
    return res.status(400).json({
      message: "Army link is required"
    });
  }

  const army = parseArmyLink(armyLink);

  if (!army) {
    return res.status(400).json({
      message: "Invalid army link"
    });
  }

  return res.json(army);
});
if (require.main === module) {
  const PORT = process.env.PORT || 3000;

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
