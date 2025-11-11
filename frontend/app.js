let students_list = [];
let sel;

async function getStudentsList() {
  return fetch("/students_list")
    .then((response) => {
      if (!response.ok) throw new Error(`Response status: ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      console.error(error.message);
      return [];
    });
}

async function downloadIcs() {
  try {
    const response = await fetch("/get_ics/" + sel.value);
    if (!response.ok) throw new Error(`Response status: ${response.status}`);

    const blob = await response.blob();

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "colloscope.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error(error.message);
  }
}

async function getNextColles(id) {
  return fetch("/next_colles/" + id)
    .then((response) => {
      if (!response.ok) throw new Error(`Response status: ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      console.error(error.message);
      return [];
    });
}

async function updateDisplayedColles() {
  const noStudent = document.getElementById("no-student");
  const loading = document.getElementById("loading");
  const container = document.querySelector(".next-colles");
  let id = sel.value;

  Array.from(container.children).forEach((child) => {
    if (child !== noStudent && child !== loading) child.remove();
  });

  if (!id && localStorage.getItem("selected-student")) {
    id = localStorage.getItem("selected-student");
  }

  if (!id) {
    noStudent.hidden = false;
    loading.hidden = true;
    return;
  }

  localStorage.setItem("selected-student", id);

  noStudent.hidden = true;
  loading.hidden = false;

  const nextColles = await getNextColles(id);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  nextColles.sort((a, b) => {
    const dateA = new Date(
      a.time[0],
      a.time[1] - 1,
      a.time[2],
      a.time[3],
      a.time[4]
    );
    const dateB = new Date(
      b.time[0],
      b.time[1] - 1,
      b.time[2],
      b.time[3],
      b.time[4]
    );
    return dateA - dateB;
  });

  let delay = 0;
  nextColles.forEach((colle) => {
    const session = new Date(colle.time[0], colle.time[1] - 1, colle.time[2]);
    if (session >= today) {
      const card = document.createElement("div");
      card.classList.add("colle-card");

      const dateSquare = document.createElement("div");
      dateSquare.classList.add("date-square");

      const day = document.createElement("p");
      day.classList.add("day");
      day.textContent = colle.time[2];

      const month = document.createElement("p");
      month.classList.add("month");
      month.textContent = new Intl.DateTimeFormat("fr-FR", {
        month: "short",
      }).format(session);

      dateSquare.appendChild(day);
      dateSquare.appendChild(month);

      const cardContent = document.createElement("div");
      cardContent.classList.add("card-content");

      const subject = document.createElement("h3");
      subject.classList.add("subject-name");
      subject.textContent = capitalize(colle.subject);

      const info1 = document.createElement("p");
      info1.classList.add("card-text");
      info1.textContent = `${colle.time[3]}h${
        colle.time[4] == 0 ? "00" : colle.time[4]
      } - ${colle.room}`;

      const info2 = document.createElement("p");
      info2.classList.add("card-text");
      info2.textContent = colle.teacher;

      cardContent.appendChild(subject);
      cardContent.appendChild(info1);
      cardContent.appendChild(info2);

      card.appendChild(dateSquare);
      card.appendChild(cardContent);
      container.appendChild(card);

      setTimeout(() => {
        card.classList.add("show");
      }, delay);
      delay += 100;
    }
  });

  loading.hidden = true;
}

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

window.onload = (event) => {
  sel = document.getElementById("student-select");
  updateDisplayedColles();
  getStudentsList().then((sl) => {
    students_list = sl;

    sl.forEach((student) => {
      const option = document.createElement("option");
      option.value = student.student_id;
      option.textContent = student.full_name;
      sel.appendChild(option);
    });

    const savedId = localStorage.getItem("selected-student");
    if (savedId) {
      console.log("Applying id " + savedId);
      sel.value = savedId;
    }
  });
};
