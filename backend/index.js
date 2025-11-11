const express = require("express");
const sqlite3 = require("sqlite3");
const path = require("path");
const ics = require("ics");

const app = express();
const port = 3000;

const frontendPath = path.join(__dirname, "..", "frontend");

app.use(express.static(frontendPath));

let db = new sqlite3.Database("./data.db", sqlite3.OPEN_READWRITE, (err) => {
  if (err) {
    console.error(err.message);
  } else {
    console.log("Connected to SQLite.");
  }
});

app.get("/", async (req, res) => {
  res.sendFile(path.join(frontendPath, "index.html"));
});

app.get("/students_list", async (req, res) => {
  try {
    const rows = await query("SELECT student_id, full_name from students");
    res.send(rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
});

app.get("/next_colles/:studentId", async (req, res) => {
  try {
    const rows = await query(
      `
      SELECT 
        s.week, 
        c.colle_id, 
        c.subject, 
        c.teacher, 
        c.room, 
        c.day_of_week, 
        c.time,
        st.full_name
      FROM sessions s
      JOIN students st ON st.group_id = s.group_id
      JOIN colles c ON c.colle_id IN (s.colle1, s.colle2, s.colle3)
      WHERE st.student_id = ?
      ORDER BY s.week, c.colle_id
    `,
      req.params.studentId
    );

    let d = new Date();
    console.log(
      `[${d.toLocaleString()}] ${rows[0].full_name} (#${
        req.params.studentId
      }) fetched colles.`
    );

    const data = rows.map((row) => {
      const [year, month, day] = row.week.split("-").map(Number);
      const [hours, minutes] = row.time.split(":").map(Number);
      const date = new Date(
        year,
        month - 1,
        day + row.day_of_week,
        hours,
        minutes
      );

      return {
        colle_id: row.colle_id,
        subject: row.subject,
        teacher: row.teacher,
        room: row.room,
        time: [
          date.getFullYear(),
          date.getMonth() + 1,
          date.getDate(),
          date.getHours(),
          date.getMinutes(),
        ],
      };
    });
    res.send(data);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
});

app.get("/get_colles", async (req, res) => {
  try {
    const rows = await query("SELECT * FROM colles");
    res.send(rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
});

app.get("/get_ics/:studentId", async (req, res) => {
  try {
    const rows = await query(
      "SELECT week, colle1, colle2, colle3, full_name FROM sessions JOIN students on students.group_id = sessions.group_id WHERE students.student_id = (?)",
      req.params.studentId
    );

    let d = new Date();
    console.log(
      `[${d.toLocaleString()}] ${rows[0].full_name} (#${
        req.params.studentId
      }) downloaded a calendar.`
    );

    const eventPromises = [];
    rows.forEach((row) => {
      eventPromises.push(getEvent(row.colle1, row.week));
      eventPromises.push(getEvent(row.colle2, row.week));
      if (row.colle3 != null) {
        eventPromises.push(getEvent(row.colle3, row.week));
      }
    });

    let events = await Promise.all(eventPromises);

    // Ignore past colles
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    events = events.filter((event) => {
      const [year, month, day, hour, minute] = event.start;
      const eventDate = new Date(year, month - 1, day, hour, minute);
      return eventDate >= today;
    });

    const { error, value } = ics.createEvents(events);

    if (error) {
      console.log(error);
      return;
    }

    res.setHeader("Content-Disposition", "attachment; filename=colloscope.ics");
    res.setHeader("Content-Type", "text/calendar");

    res.send(value);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
});

async function getEvent(colle_id, week) {
  const data = await getColleSessionData(colle_id, week);
  let particle = ["anglais", "informatique"].includes(data.subject)
    ? "d'"
    : "de ";
  return {
    title: `Colle ${particle}${data.subject} avec ${data.teacher} (${data.colle_id})`,
    location: data.room,
    start: data.time,
    duration: { hours: 1, minutes: 0 },
  };
}

async function getColleSessionData(colle_id, week) {
  try {
    const rows = await query(
      "SELECT * FROM colles WHERE colle_id = (?)",
      colle_id
    );
    
    let fdow = week.split("-");
    let time = rows[0].time.split(":");

    let datetime = [
      parseInt(fdow[0]),
      parseInt(fdow[1]),
      parseInt(fdow[2]) + rows[0].day_of_week,
      parseInt(time[0]),
      parseInt(time[1]),
    ];

    switch (fdow[1]) {
      case "02":
        if (datetime[2] > 28) {
          datetime[1]++;
          datetime[2] -= 28;
        }
        break;
      case ("01", "03", "05", "07", "08", "10"):
        if (datetime[2] > 31) {
          datetime[1]++;
          datetime[2] -= 31;
        }
        break;
      default:
        if (datetime[2] > 30) {
          datetime[1]++;
          datetime[2] -= 30;
        }
        break;
    }

    if (datetime[1] > 12) {
      datetime[0]++;
      datetime[1] -= 12;
    }

    return {
      colle_id: colle_id,
      subject: rows[0].subject,
      teacher: rows[0].teacher,
      room: rows[0].room,
      time: datetime,
    };
  } catch (err) {
    console.error(err);
  }
}

app.listen(port, "0.0.0.0", () => {
  console.log(`App listening on port ${port}`);
});

const query = async (sql, params) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      resolve(rows);
    });
  });
};

async function getNextColles(student_id) {
  try {
    const rows = await query("SELECT full_name from students");
    let students_list = [];
    rows.forEach((row) => {
      students_list.push(row["full_name"]);
    });
    res.send(students_list);
  } catch (err) {
    console.error(err);
    res.status(500).send("Database error");
  }
}
