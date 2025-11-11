import camelot
import re
import sqlite3

mois_fr = {
    "janv": 1,
    "févr": 2,
    "mars": 3,
    "avr": 4,
    "mai": 5,
    "juin": 6,
    "juil": 7,
    "août": 8,
    "sept": 9,
    "oct": 10,
    "nov": 11,
    "déc": 12,
}
jours_fr = {
    "lundi": 0,
    "mardi": 1,
    "mercredi": 2,
    "jeudi": 3,
    "vendredi": 4,
    "samedi": 5,
    "dimanche": 6,
}


def format_date(date_str, school_year_start):
    parts = date_str.split("-")
    if len(parts) != 2:
        return None
    day = int(parts[0])
    month_str = parts[1].lower()
    month = mois_fr.get(month_str)
    if not month:
        return None

    if month >= 9:
        year = school_year_start
    else:
        year = school_year_start + 1

    return f"{year:04d}-{month:02d}-{day:02d}"


def parse_time(time_str):
    match = re.match(r"(\d{1,2})h(\d{0,2})", time_str)
    if match:
        hour = int(match.group(1))
        minute = int(match.group(2)) if match.group(2) else 0
        return f"{hour:02d}:{minute:02d}:00"
    return None


def get_tables_as_dict(year, pdf_path):
    students = []
    sessions = []
    colles = []
    tables = camelot.read_pdf(pdf_path, pages="1")
    for table in tables:  # Iterate throught found tables
        df = table.df

        if "Groupes de colles MP2I 2025-2026" in df.iloc[0].values:  # Groups table
            for i, row in df.iterrows():
                cell_0 = str(df.iloc[i, 0])
                if cell_0.startswith("Gr "):
                    group_id = int("".join([c for c in cell_0 if c.isdigit()]))
                    for j, cell in enumerate(row):
                        cell_str = str(cell)
                        if j == 0:
                            continue

                        students.append(
                            {
                                "student_id": group_id * 3 - (3 - (j - 1)),
                                "full_name": cell_str,
                                "group_id": group_id,
                            }
                        )

        if "Semaines de colles" in df.iloc[0].values:  # Sessions table
            for i, row in df.iterrows():
                cell_0 = str(df.iloc[i, 0])
                if cell_0.startswith("Gr "):
                    group_id = int("".join([c for c in cell_0 if c.isdigit()]))
                    for j, cell in enumerate(row):
                        cell_str = str(cell)
                        if j == 0:
                            continue

                        week = df.iloc[1, j]
                        parts = re.split(r"\s+", cell_str) # One or multiple spaces

                        sessions.append(
                            {
                                "week": format_date(week, year),
                                "group_id": group_id,
                                "colle1": parts[0],
                                "colle2": parts[1],
                                "colle3": None,
                            }
                        )

        if any(
            str(cell).startswith("Colles d")
            and cell != "Colles de français - philosophie"
            for cell in df.iloc[0].values
        ): # Colles table
            subject = None
            for i, row in df.iterrows():
                cell_0 = str(row[0]).strip()

                if cell_0.lower().startswith("colles d"):
                    subject = cell_0.replace("Colles d", "").strip()
                    continue

                if cell_0.lower() in ["nom", ""]:
                    continue

                if not str(row[2]).strip():
                    continue

                teacher = row[0].strip()
                day_time_str = row[1].strip()
                code = row[2].strip()

                if code.startswith("M"):
                    subject = "maths"
                elif code.startswith("P"):
                    subject = "physique"
                elif code.startswith("I"):
                    subject = "informatique"
                elif code.startswith("A"):
                    subject = "anglais"
                else:
                    subject = None

                room = row[3].strip()

                day_match = re.match(
                    r"([a-zé]+)\s*(\d{1,2}h\d{0,2})?", day_time_str.lower()
                )
                if day_match:
                    day_name = day_match.group(1)
                    day_of_week = jours_fr.get(day_name, None)
                    time_str = day_match.group(2)
                    time = parse_time(time_str) if time_str else None
                else:
                    day_of_week = None
                    time = None

                colles.append(
                    {
                        "colle_id": code,
                        "subject": subject,
                        "teacher": teacher,
                        "room": room,
                        "day_of_week": day_of_week,
                        "time": time,
                    }
                )
    return (students, colles, sessions)


def generate_database(db_path, students, colles, sessions):
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Tables creation
    cursor.execute(
        """
    CREATE TABLE IF NOT EXISTS students (
        student_id INTEGER PRIMARY KEY,
        full_name TEXT,
        group_id INTEGER
    )
    """
    )

    cursor.execute(
        """
    CREATE TABLE IF NOT EXISTS sessions (
        week TEXT,
        group_id INTEGER,
        colle1 TEXT,
        colle2 TEXT,
        colle3 TEXT
    )
    """
    )

    cursor.execute(
        """
    CREATE TABLE IF NOT EXISTS colles (
        colle_id TEXT PRIMARY KEY,
        subject TEXT,
        teacher TEXT,
        room TEXT,
        day_of_week INTEGER,
        time TEXT
    )
    """
    )

    # Students
    cursor.executemany(
        "INSERT OR REPLACE INTO students (student_id, full_name, group_id) VALUES (?, ?, ?)",
        [(s["student_id"], s["full_name"], s["group_id"]) for s in students],
    )

    # Sessions
    cursor.executemany(
        "INSERT INTO sessions (week, group_id, colle1, colle2, colle3) VALUES (?, ?, ?, ?, ?)",
        [
            (s["week"], s["group_id"], s["colle1"], s["colle2"], s["colle3"])
            for s in sessions
        ],
    )

    # Colles
    cursor.executemany(
        "INSERT OR REPLACE INTO colles (colle_id, subject, teacher, room, day_of_week, time) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (
                c["colle_id"],
                c["subject"],
                c["teacher"],
                c["room"],
                c["day_of_week"],
                c["time"],
            )
            for c in colles
        ],
    )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    year = int(input("Début de l'année scolaire en cours : "))
    pdf_path = input("Chemin vers le colloscope (pdf) : ")
    db_path = input("Chemin vers la base de données : ")

    students, colles, sessions = get_tables_as_dict(year, pdf_path)
    generate_database(db_path, students, colles, sessions)

    print("Base de donnée générée !")
