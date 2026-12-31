"""Tests for the sync scripts, on the standard library: python3 -m unittest discover tests"""

import io
import json
import os
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from contextlib import chdir, redirect_stdout
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import languages_update_script as languages
import mood_sync_script as mood
import projects_sync_script as projects
import activity_card_script as activity
import sync_http

READ = {
    "private": True,
    "url": "https://github.com/KathFK1234/secret",
    "started": "2026-01-01",
    "updated": "2026-10-30",
    "commits": 12,
    "recent": [{"date": "2026-10-30", "subject": "Add a secret thing"}],
}


class Quiet(unittest.TestCase):
    """For code that reports as it goes: what it prints is kept out of the test log."""

    def setUp(self):
        self.printed = self.enterContext(redirect_stdout(io.StringIO()))


class MarkReviewed(Quiet):
    def test_a_folder_that_does_not_exist_stops_it_before_anything_is_marked(self):
        reviewed = {"healing-hive": {"sha": "old", "date": "2026-10-01"}}
        with self.assertRaises(SystemExit) as stopped:
            projects.mark_reviewed(None, reviewed, ["healing-hive", "healing_hive"])
        self.assertIn("healing_hive", str(stopped.exception.code))
        self.assertEqual(reviewed["healing-hive"]["sha"], "old")


    def test_a_project_it_could_not_read_fails_the_command_and_keeps_the_others(self):
        class Reader:
            def read(self, project):
                if project["folder"] == "healing-hive":
                    raise projects.Unavailable("HTTP 504")
                return {"head": "new", "updated": "2026-11-02"}

        reviewed = {"healing-hive": {"sha": "old", "date": "2026-10-01"}}
        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            with self.assertRaises(SystemExit) as stopped:
                projects.mark_reviewed(Reader(), reviewed, ["healing-hive", "mindconnect"])
            written = json.loads(Path(projects.REVIEWED).read_text())
        self.assertIn("Healing Hive", str(stopped.exception.code))
        self.assertEqual(written["healing-hive"]["sha"], "old")
        self.assertEqual(written["mindconnect"]["sha"], "new")


    def test_a_project_github_cannot_find_asks_for_a_token_not_another_try(self):
        class Reader:
            def read(self, project):
                raise projects.Missing("HTTP 404")

        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            with self.assertRaises(SystemExit) as stopped:
                projects.mark_reviewed(Reader(), {}, ["murengeti-lab"])
        self.assertIn("GITHUB_TOKEN", str(stopped.exception.code))
        self.assertNotIn("try again", str(stopped.exception.code))


    def test_each_project_left_unmarked_says_what_would_mark_it(self):
        class Reader:
            def commit(self, project, ref):
                raise {"healing-hive": projects.Unavailable("HTTP 422"), "murengeti-lab": projects.Missing("HTTP 404")}.get(
                    project["folder"], projects.Unavailable("HTTP 504"))

        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            with self.assertRaises(SystemExit) as stopped:
                projects.mark_reviewed(Reader(), {}, ["healing-hive@deadbee", "murengeti-lab@abc1234", "mindconnect@abc1234"])
        said = str(stopped.exception.code)
        self.assertIn("Healing Hive (GitHub has no such commit", said)
        self.assertIn("Murengeti Lab System (a private repository needs a token", said)
        self.assertIn("MindConnect (try again)", said)


    def test_a_named_commit_is_marked_even_when_the_project_has_moved_past_it(self):
        class Reader:
            def read(self, project):
                return {"head": "newest, never read", "updated": "2026-11-30"}

            def commit(self, project, ref):
                return {"head": f"{ref}-in-full", "updated": "2026-11-27"}

            def behind(self, project, old, new):
                return 0

        reviewed = {"kazi-hakika": {"sha": "old", "date": "2026-11-01"}}
        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            projects.mark_reviewed(Reader(), reviewed, ["kazi-hakika@e0b4ccb"])
        self.assertEqual(reviewed["kazi-hakika"], {"sha": "e0b4ccb-in-full", "date": "2026-11-27"})

    def test_a_named_commit_behind_the_mark_marks_nothing_at_all(self):
        class Reader:
            def commit(self, project, ref):
                return {"head": f"{ref}-in-full", "updated": "2026-12-04"}

            def behind(self, project, old, new):
                return 7 if project["folder"] == "kazi-hakika" else 0

        reviewed = {
            "kazi-hakika": {"sha": "dd5af8d-in-full", "date": "2026-12-04"},
            "healing-hive": {"sha": "old", "date": "2026-12-01"},
        }
        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            with self.assertRaises(SystemExit) as stopped:
                projects.mark_reviewed(Reader(), reviewed, ["healing-hive@38d3ac6", "kazi-hakika@ae34064"])
            self.assertFalse(Path(projects.REVIEWED).exists())
        self.assertIn("kazi-hakika@ae34064 is 7 commits behind its mark dd5af8d", str(stopped.exception.code))
        self.assertEqual(reviewed["kazi-hakika"]["sha"], "dd5af8d-in-full")
        self.assertEqual(reviewed["healing-hive"]["sha"], "old")
        self.assertNotIn("marked as revised", self.printed.getvalue())

    def test_one_commit_behind_is_said_in_the_singular(self):
        reader = SimpleNamespace(commit=lambda project, ref: {"head": ref, "updated": "2026-12-04"}, behind=lambda *_: 1)
        with self.assertRaises(SystemExit) as stopped:
            projects.mark_reviewed(reader, {"kazi-hakika": {"sha": "newer", "date": "2026-12-04"}}, ["kazi-hakika@older"])
        self.assertIn("is 1 commit behind its mark newer", str(stopped.exception.code))

    def test_github_says_a_commit_is_behind_only_when_it_is_older_on_the_same_line(self):
        reader = projects.GitHub.__new__(projects.GitHub)
        asked = []
        answers = {"ahead": 7, "behind": 0, "identical": 0, "diverged": 0}
        for status, expected in answers.items():
            def get(path, status=status, **_):
                asked.append(path)
                return SimpleNamespace(json=lambda: {"status": status, "ahead_by": 7})

            reader.get = get
            self.assertEqual(reader.behind({"repo": "a/b"}, "old", "n/ew"), expected, status)
        self.assertEqual(asked[0], "/repos/a/b/compare/n%2Few...old")

        def lost(path, **_):
            raise projects.Missing("HTTP 404")

        reader.get = lost
        self.assertEqual(reader.behind({"repo": "a/b"}, "gone", "new"), 0)

    def test_a_missing_commit_after_the_at_sign_marks_nothing(self):
        reviewed = {"kazi-hakika": {"sha": "old", "date": "2026-11-01"}}
        with self.assertRaises(SystemExit):
            projects.mark_reviewed(None, reviewed, ["kazi-hakika@"])
        self.assertEqual(reviewed["kazi-hakika"]["sha"], "old")

    def test_github_is_asked_for_exactly_the_commit_named(self):
        reader = projects.GitHub.__new__(projects.GitHub)
        asked = []

        def get(path, **_):
            asked.append(path)
            return SimpleNamespace(json=lambda: {"sha": "abc", "commit": {"committer": {"date": "2026-11-27T10:00:00Z"}}})

        reader.get = get
        self.assertEqual(reader.commit({"repo": "a/b"}, "x/../y?z"), {"head": "abc", "updated": "2026-11-27"})
        self.assertEqual(asked, ["/repos/a/b/commits/x%2F..%2Fy%3Fz"])


    def test_naming_one_project_leaves_the_others_marks_alone(self):
        reader = SimpleNamespace(read=lambda project: {"head": "new", "updated": "2026-11-30"})
        reviewed = {"healing-hive": {"sha": "old", "date": "2026-10-01"}}
        with tempfile.TemporaryDirectory() as folder, patch.object(projects, "REVIEWED", f"{folder}/reviewed.json"):
            projects.mark_reviewed(reader, reviewed, ["kazi-hakika"])
        self.assertEqual(reviewed["healing-hive"]["sha"], "old")
        self.assertEqual(reviewed["kazi-hakika"]["sha"], "new")


class Checking(Quiet):
    def check(self, error, quiet):
        def since(project, sha):
            raise error

        reviewed = {project["folder"]: {"sha": "x", "date": "2026-11-01"} for project in projects.PROJECTS}
        projects.check(SimpleNamespace(since=since), reviewed, quiet)
        return self.printed.getvalue()

    def test_a_project_that_could_not_be_read_is_said_even_when_quiet(self):
        self.assertIn("Could not check", self.check(projects.Unavailable("HTTP 504"), True))

    def test_a_project_not_cloned_here_is_only_said_when_asked_in_full(self):
        self.assertEqual(self.check(projects.NoClone("no clone found"), True), "")
        self.assertIn("no clone found", self.check(projects.NoClone("no clone found"), False))

    def report(self, found):
        one = {"name": "Open", "repo": "me/open", "folder": "open"}
        with patch.object(projects, "PROJECTS", [one]):
            projects.check(SimpleNamespace(since=lambda *_: found), {"open": {"sha": "x", "date": "2026-11-01"}}, False)
        return self.printed.getvalue()

    def test_a_lost_mark_is_said_with_its_date(self):
        self.assertIn("history rewritten or not fetched since the write-up was revised on 2026-11-01", self.report({"lost": True}))

    def test_the_mark_to_make_names_the_commit_that_was_checked(self):
        said = self.report({"count": 2, "new": ["b", "a"], "head": "8b49993ebddd"})
        self.assertIn("--mark-reviewed open@8b49993\n", said)

    def test_with_no_commit_to_name_the_mark_names_the_folder(self):
        said = self.report({"lost": True})
        self.assertIn("--mark-reviewed open\n", said)

    def test_a_long_list_is_cut_and_says_so(self):
        said = self.report({"count": 8, "new": [f"commit {number}" for number in range(8)]})
        self.assertIn("8 new commits", said)
        self.assertIn("commit 4\n", said)
        self.assertNotIn("commit 5", said)
        self.assertIn("... and 3 more", said)

    def test_a_list_that_fits_is_shown_whole(self):
        said = self.report({"count": 5, "new": [f"commit {number}" for number in range(5)]})
        self.assertIn("commit 4\n", said)
        self.assertNotIn("more", said)


class ReadingFromGitHub(unittest.TestCase):
    def test_an_answer_that_is_not_json_keeps_what_was_known(self):
        page = projects.GitHub(None)
        answer = SimpleNamespace(status_code=200, json=lambda: json.loads("<html>Back soon</html>"))
        page.http = SimpleNamespace(get=lambda *_, **__: answer)
        with self.assertRaises(projects.Unavailable):
            page.read({"repo": "a/b"})

    def test_an_answer_that_is_not_a_success_keeps_what_was_known(self):
        for status in (403, 429, 500, 503):
            page = projects.GitHub(None)
            answer = SimpleNamespace(status_code=status, json=lambda: {"message": "no"})
            page.http = SimpleNamespace(get=lambda *_, answer=answer, **__: answer)
            with self.assertRaises(projects.Unavailable):
                page.read({"repo": "a/b"})

    def test_the_first_commit_is_found_on_the_last_page_and_the_list_is_kept_short(self):
        def commit(number):
            return {"sha": f"c{number}", "parents": [{}],
                    "commit": {"message": f"commit {number}", "committer": {"date": f"2026-{number // 28 + 1:02}-{number % 28 + 1:02}T10:00:00Z"}}}

        def get(path, per_page=0, page=1, **_):
            if not path.endswith("/commits"):
                return SimpleNamespace(json=lambda: {"private": False, "html_url": "https://github.com/a/b"})
            newest_first = [commit(number) for number in reversed(range(40))]
            return SimpleNamespace(
                headers={"Link": '<https://api.github.com/x?per_page=1&page=40>; rel="last"'},
                json=lambda: newest_first[(page - 1) * per_page:page * per_page])

        reader = projects.GitHub.__new__(projects.GitHub)
        reader.get = get
        read = reader.read({"repo": "a/b"})
        self.assertEqual((read["commits"], read["started"], read["updated"]), (40, "2026-01-01", "2026-02-12"))
        self.assertEqual([entry["subject"] for entry in read["recent"]], [f"commit {number}" for number in range(39, 27, -1)])

    def test_a_404_is_told_apart_from_every_other_failure(self):
        # check() reads a 404 on a comparison as a lost mark
        page = projects.GitHub(None)
        page.http = SimpleNamespace(get=lambda *_, **__: SimpleNamespace(status_code=404))
        with self.assertRaises(projects.Missing):
            page.get("/repos/a/b")

    def test_the_newest_commit_compared_is_kept_unless_the_list_was_cut(self):
        def reader(ahead_by):
            compared = [{"sha": f"sha{n}", "commit": {"message": f"m{n}"}, "parents": [{}]} for n in range(2)]
            reader = projects.GitHub.__new__(projects.GitHub)
            reader.get = lambda path, **_: SimpleNamespace(
                json=lambda: {"ahead_by": ahead_by, "commits": compared, "default_branch": "main", "private": False})
            return reader

        self.assertEqual(reader(2).since({"repo": "a/b"}, "old")["head"], "sha1")
        self.assertNotIn("head", reader(300).since({"repo": "a/b"}, "old"))

    def test_what_is_new_is_listed_newest_first(self):
        def get(path, **_):
            compared = [{"sha": message, "commit": {"message": message}, "parents": [{}]} for message in ("older", "newer")]
            return SimpleNamespace(json=lambda: {"ahead_by": 2, "commits": compared, "default_branch": "main", "private": False})

        reader = projects.GitHub.__new__(projects.GitHub)
        reader.get = get
        self.assertEqual(reader.since({"repo": "a/b"}, "old")["new"], ["newer", "older"])

    def test_merge_commits_stay_out_of_the_list(self):
        def commit(message, parents):
            return {"sha": message, "parents": [{}] * parents, "commit": {"message": message, "committer": {"date": "2026-11-27T10:00:00Z"}}}

        commits = [commit("Merge branch", 2), commit("Real work", 1)]
        reader = projects.GitHub.__new__(projects.GitHub)
        reader.get = lambda path, **_: SimpleNamespace(
            headers={}, json=lambda: commits if "/commits" in path else {"private": False, "html_url": "https://github.com/a/b"})
        read = reader.read({"repo": "a/b"})
        self.assertEqual([entry["subject"] for entry in read["recent"]], ["Real work"])
        self.assertEqual(read["head"], "Merge branch")


class ComparingWithTheMark(unittest.TestCase):
    PROJECT = {"repo": "a/b", "folder": "b"}

    def reader(self, compare):
        reader = projects.GitHub.__new__(projects.GitHub)

        def get(path, **_):
            if "/compare/" in path:
                raise compare
            return SimpleNamespace(json=lambda: {"default_branch": "main", "private": False})

        reader.get = get
        return reader

    def test_a_commit_github_cannot_find_is_a_lost_mark(self):
        found = self.reader(projects.Missing("HTTP 404")).since(self.PROJECT, "old")
        self.assertEqual(found, {"lost": True})

    def test_github_being_down_is_not_taken_for_a_rewritten_history(self):
        with self.assertRaises(projects.Unavailable):
            self.reader(projects.Unavailable("HTTP 504")).since(self.PROJECT, "old")


class CheckingAPrivateProject(unittest.TestCase):
    """--check prints into the workflow's public log, so it follows the same rule as the site."""

    def since(self, project):
        reader = projects.GitHub.__new__(projects.GitHub)
        commit = {"sha": "abc1234def", "commit": {"message": "Add a secret thing\n\nDetails"}, "parents": [{}]}

        def get(path, **_):
            if "/compare/" in path:
                return SimpleNamespace(json=lambda: {"ahead_by": 1, "commits": [commit]})
            return SimpleNamespace(json=lambda: {"default_branch": "main", "private": True})

        reader.get = get
        return reader.since(project, "old")

    def test_an_unshared_project_is_counted_but_its_commits_are_not_named(self):
        found = self.since({"repo": "a/secret", "folder": "secret"})
        self.assertEqual(found, {"count": 1, "head": "abc1234def"})

    def test_a_shared_project_names_its_commits(self):
        found = self.since({"repo": "a/secret", "folder": "secret", "share": True})
        self.assertEqual(found, {"count": 1, "new": ["Add a secret thing"], "head": "abc1234def"})


class PrivateProjects(unittest.TestCase):
    def test_a_private_project_keeps_its_link_and_commits_to_itself(self):
        entry = projects.public_entry({"name": "Secret", "folder": "secret"}, READ)
        self.assertIsNone(entry["url"])
        self.assertEqual(entry["recent"], [])

    def test_a_private_project_shares_commits_only_when_told_to(self):
        entry = projects.public_entry({"name": "Secret", "folder": "secret", "share": True}, READ)
        self.assertEqual(entry["recent"], READ["recent"])
        self.assertIsNone(entry["url"])

    def test_an_unshared_project_shows_only_its_commit_count(self):
        entry = projects.public_entry({"name": "Secret", "folder": "secret"}, READ)
        table = projects.format_lately([entry])
        self.assertIn("private work · 12 commits so far", table)
        self.assertNotIn("Add a secret thing", table)

    def test_the_project_that_changed_last_comes_first(self):
        older, newer = ({**projects.public_entry({"name": name, "folder": name}, READ), "updated": updated}
                        for name, updated in (("Older", "2026-10-30"), ("Newer", "2026-11-02")))
        table = projects.format_lately([older, newer])
        self.assertLess(table.index("Newer"), table.index("Older"))

    def test_a_team_project_stays_out_of_the_table(self):
        entry = projects.public_entry({"name": "Team", "folder": "team", "team": True}, {**READ, "private": False})
        self.assertNotIn("Team", projects.format_lately([entry]))


class ReadingAllProjects(Quiet):
    """A whole run: what is written, what is kept and what is not published."""

    ONE = {"name": "Secret", "repo": "me/secret", "folder": "secret"}
    TWO = {"name": "Open", "repo": "me/open", "folder": "open"}

    def run_with(self, answers, known=(), *args):
        """Run main() in an empty folder. `answers` maps a folder to what is read, or to the error reading it gives."""
        def read(project):
            answer = answers[project["folder"]]
            if isinstance(answer, Exception):
                raise answer
            return dict(answer)

        where = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(chdir(where))
        data = Path(projects.DATA)
        data.parent.mkdir(parents=True)
        data.write_text(json.dumps({"projects": list(known)}))
        Path(projects.README).write_text(f"{projects.START_MARKER}\n{projects.END_MARKER}\n")
        wanted = [project for project in (self.ONE, self.TWO) if project["folder"] in answers]
        with (
            patch.object(projects, "PROJECTS", wanted),
            patch.object(projects, "Local", lambda root: SimpleNamespace(read=read)),
            patch.object(projects.os, "chdir"),
            patch.object(sys, "argv", ["projects_sync_script.py", "--local", "..", *args]),
        ):
            projects.main()
        return json.loads(data.read_text())["projects"]

    def entry(self, project, **changes):
        return {**projects.public_entry(project, {**READ, "private": False}), **changes}

    def test_a_clone_of_a_project_github_never_described_is_taken_for_private(self):
        [written] = self.run_with({"secret": {**READ, "private": None}})
        self.assertTrue(written["private"])
        self.assertIsNone(written["url"])
        self.assertEqual(written["recent"], [])
        self.assertNotIn("Add a secret thing", Path(projects.README).read_text())
        self.assertNotIn("Add a secret thing", Path("content/home/projects/secret/CHANGELOG.md").read_text())

    def test_a_clone_keeps_what_github_last_said(self):
        [written] = self.run_with({"open": {**READ, "private": None}}, [self.entry(self.TWO)])
        self.assertFalse(written["private"])
        self.assertEqual(written["recent"], READ["recent"])

    def test_a_project_that_cannot_be_read_keeps_its_last_data(self):
        known = self.entry(self.TWO, commits=99)
        written = self.run_with({"secret": READ, "open": projects.Unavailable("HTTP 504")}, [known])
        self.assertEqual(written[1], known)

    def test_a_project_never_read_is_left_out_and_the_rest_are_written(self):
        written = self.run_with({"secret": projects.Unavailable("HTTP 504"), "open": {**READ, "private": False}})
        self.assertEqual([entry["folder"] for entry in written], ["open"])

    def test_nothing_read_fails_the_run_and_writes_nothing(self):
        with self.assertRaises(SystemExit):
            self.run_with({"secret": projects.Unavailable("HTTP 504")})
        self.assertEqual(json.loads(Path(projects.DATA).read_text()), {"projects": []})
        self.assertFalse(Path(projects.CONTENT).exists())

    def test_a_dry_run_writes_nothing(self):
        self.assertEqual(self.run_with({"open": {**READ, "private": False}}, (), "--dry-run"), [])
        self.assertFalse(Path(projects.CONTENT).exists())
        self.assertEqual(Path(projects.README).read_text(), f"{projects.START_MARKER}\n{projects.END_MARKER}\n")


class CommitSubjects(unittest.TestCase):
    def test_html_cannot_get_through_a_table_cell(self):
        self.assertEqual(projects.cell("a <b> & c"), "a &lt;b&gt; &amp; c")

    def test_a_pipe_cannot_end_the_cell(self):
        self.assertEqual(projects.cell("a | b"), "a \\| b")

    def test_a_link_or_an_image_is_shown_as_typed(self):
        self.assertEqual(projects.cell("see [here](https://x.example)"), "see \\[here\\](https<span>:</span>//x.example)")
        self.assertEqual(projects.cell("![x](https://x.example/p.png)"), "\\!\\[x\\](https<span>:</span>//x.example/p.png)")
        # A backslash already there must not undo the one added
        self.assertEqual(projects.cell("\\[here](x)"), "\\\\\\[here\\](x)")
        self.assertEqual(projects.cell("Stop! `a[0]!`"), "Stop\\! `a[0]!`")

    def test_bold_italics_and_strikethrough_are_shown_as_typed(self):
        self.assertEqual(projects.cell("Add __init__ to x"), "Add \\_\\_init\\_\\_ to x")
        self.assertEqual(projects.cell("Take *args* and ~~no~~"), "Take \\*args\\* and \\~\\~no\\~\\~")
        self.assertEqual(projects.cell("rename snake_case_name"), "rename snake_case_name")
        self.assertEqual(projects.cell("https://x.example/_a_"), "https<span>:</span>//x.example/\\_a\\_")

    def test_a_bare_address_is_not_made_a_link(self):
        self.assertEqual(projects.cell("www.x.example"), "www<span>.</span>x.example")
        self.assertEqual(projects.cell("WWW.x.example"), "WWW<span>.</span>x.example")
        self.assertEqual(projects.cell("me@x.example"), "me<span>@</span>x.example")
        self.assertEqual(projects.cell("mailto:me@x.example"), "mailto<span>:</span>me<span>@</span>x.example")
        # A full stop, a colon or an at sign that starts nothing is left alone
        self.assertEqual(projects.cell("Fix a.b: c @ d."), "Fix a.b: c @ d.")

    def test_emoji_names_and_maths_are_shown_as_typed(self):
        self.assertEqual(projects.cell("Add :tada: here"), "Add <span>:</span>tada: here")
        self.assertEqual(projects.cell("from $x^2$"), "from <span>$</span>x^2<span>$</span>")
        self.assertEqual(projects.cell("$`y`$"), "<span>$</span>`y`<span>$</span>")
        self.assertEqual(projects.cell("run `$HOME:/x@y`"), "run `$HOME:/x@y`")

    def test_code_keeps_its_characters(self):
        self.assertEqual(projects.cell("use `a<b>` here"), "use `a<b>` here")
        self.assertEqual(projects.cell("use ``a`[b]`` here"), "use ``a`[b]`` here")

    def test_backticks_that_do_not_pair_are_not_code(self):
        self.assertEqual(projects.cell("see `` [a](b) ` <i>"), "see `` \\[a\\](b) ` &lt;i&gt;")
        self.assertEqual(projects.cell("odd ` [a](b)"), "odd ` \\[a\\](b)")
        self.assertEqual(projects.cell("``"), "``")
        # A longer run neither ends a shorter one nor holds its end
        self.assertEqual(projects.cell("`[a]`` b"), "`\\[a\\]`` b")
        self.assertEqual(projects.cell("`a``[b]` c"), "`a``[b]` c")

    def test_the_subject_is_the_first_line(self):
        self.assertEqual(projects.subject("  Title\n\nBody"), "Title")
        self.assertEqual(projects.subject("  "), "")

    def test_the_subject_holds_nothing_unseen_that_changes_how_it_reads(self):
        self.assertEqual(projects.subject("Add \u202egnp.evil\u202c \x1b[31mred\x07"), "Add gnp.evil [31mred")
        self.assertEqual(projects.subject("\u202e"), "")
        self.assertEqual(projects.subject("Zoë’s café, 👍 ok"), "Zoë’s café, 👍 ok")

    def test_a_date_is_read_in_utc(self):
        self.assertEqual(projects.day("2026-10-30T23:30:00-03:00"), "2026-10-31")


class Markers(unittest.TestCase):
    def test_projects_replaces_between_markers_only(self):
        self.assertEqual(projects.replace_between("a[s]old[e]b", "[s]", "[e]", "new", inline=True), "a[s]new[e]b")

    def test_projects_leaves_content_alone_without_both_markers(self):
        self.assertEqual(projects.replace_between("a[s]old", "[s]", "[e]", "new"), "a[s]old")

    def test_languages_says_when_markers_are_missing(self):
        self.assertIsNone(languages.replace_between("no markers", "[s]", "[e]", "new"))

    def test_languages_takes_a_replacement_as_plain_text(self):
        self.assertEqual(languages.replace_between("[s]\nold\n[e]", "[s]", "[e]", r"C# \1"), "[s]\nC# \\1\n[e]")


class Manifests(unittest.TestCase):
    def test_package_json_lists_both_kinds_of_dependency(self):
        text = '{"dependencies": {"React": "1"}, "devDependencies": {"vite": "1"}}'
        self.assertEqual(languages.parse_manifest("a/package.json", text), {"react", "vite"})

    def test_a_broken_package_json_lists_nothing(self):
        self.assertEqual(languages.parse_manifest("package.json", "{broken"), set())

    def test_a_manifest_path_is_sent_whole_even_with_url_characters_in_it(self):
        fetcher = languages.GitHubLanguageFetcher("me")
        asked = []

        def get(url, **_):
            asked.append(url)
            return SimpleNamespace(status_code=200, text="{}", raise_for_status=lambda: None)

        public = {"private": False, "full_name": "me/app", "default_branch": "main", "url": "https://api.github.com/repos/me/app"}
        with patch.object(languages.http, "get", get):
            fetcher.fetch_file(public, "web #2/what?/package.json")
            fetcher.fetch_file({**public, "private": True}, "web #2/what?/package.json")
        self.assertEqual(asked, [
            "https://raw.githubusercontent.com/me/app/main/web%20%232/what%3F/package.json",
            "https://api.github.com/repos/me/app/contents/web%20%232/what%3F/package.json",
        ])

    def test_requirements_lose_their_versions_and_comments(self):
        text = "FastAPI==1.0\n# a comment\n--hash=sha256:abc\nrequests>=2\n"
        self.assertEqual(languages.parse_manifest("requirements.txt", text), {"fastapi", "requests"})


class Tools(unittest.TestCase):
    def test_railway_is_found_from_its_config_file_old_or_new(self):
        for path in ["railway.toml", "backend/railway.json", ".railway/railway.ts", ".railway/railway.py"]:
            self.assertIn("Railway", languages.detect_tools([path], {}), path)

    def test_the_claude_api_is_found_from_its_python_and_its_javascript_package(self):
        for path, text in [
            ("requirements.txt", "anthropic==1.0.0\n"),
            ("server/package.json", '{"dependencies": {"@anthropic-ai/sdk": "1.25.0"}}'),
        ]:
            self.assertEqual(languages.detect_tools([path], {path: text}), {"Claude API": ("AI", None)}, path)

    def test_a_file_merely_named_like_railway_is_not_railway(self):
        for path in ["src/railway.ts", ".railway/other.ts", "notrailway.toml"]:
            self.assertNotIn("Railway", languages.detect_tools([path], {}), path)


class MoodSync(Quiet):
    def test_only_get_endpoints_under_api_are_listed(self):
        document = {"paths": {
            "/api/mood/{location}": {"get": {"description": "Mood\nmore", "parameters": [
                {"name": "days", "in": "query", "required": True}, {"name": "location", "in": "path"}]}},
            "/api/subscribe": {"post": {}},
            "/health": {"get": {}},
        }}
        self.assertEqual(mood.read_endpoints(document), [{
            "name": "mood", "place": True, "about": "Mood", "params": [{"name": "days", "required": True}],
        }])

    def test_a_service_module_is_read_and_never_run(self):
        source = 'import nothing_of_the_kind\nraise SystemExit(1)\nCOLD_PLACES = ("Oslo",)\n'
        source += 'ACTIVITIES = (Activity("Walk", "outdoor", ("hike",)), Activity(name_from_code(), "x", ()))\n'
        places, activities = mood.read_vocabulary({"a.py": source})
        self.assertEqual(places, {"cold": ["Oslo"]})
        self.assertEqual(activities, [{"name": "Walk", "category": "outdoor", "aliases": ["hike"]}])

    def run_main(self, document, sources, *args):
        with tempfile.TemporaryDirectory() as folder:
            data, notes = Path(folder, "mood.json"), Path(folder, "API.md")
            data.write_text("last known", encoding="utf-8")
            argv = ["mood_sync_script.py", "--data", str(data), "--notes", str(notes), *args]
            with patch.object(sys, "argv", argv), patch.object(mood, "read_openapi", side_effect=[document]), \
                    patch.object(mood, "github_sources", return_value=sources):
                try:
                    mood.main()
                except SystemExit as stopped:
                    return stopped.code, data.read_text(encoding="utf-8")
            return 0, data.read_text(encoding="utf-8")

    def test_an_answer_with_nothing_in_it_keeps_the_last_data(self):
        code, data = self.run_main({"paths": {}}, {})
        self.assertEqual(code, 1)
        self.assertEqual(data, "last known")

    def test_a_full_answer_is_written(self):
        document = {"paths": {"/api/wellbeing/{location}": {"get": {"description": "Mood"}}}}
        source = 'COLD_PLACES = ("Oslo",)\nACTIVITIES = (Activity("Walk", "outdoor", ("hike",)),)\n'
        code, data = self.run_main(document, {"a.py": source})
        self.assertEqual(code, 0)
        self.assertIn("Oslo", data)

    DOCUMENT = {"paths": {"/api/wellbeing/{location}": {"get": {"description": "Mood"}}}}
    PLACES = 'COLD_PLACES = ("Oslo",)\n'
    ACTIVITIES = 'ACTIVITIES = (Activity("Walk", "outdoor", ("hike",)),)\n'

    def test_an_answer_missing_any_one_part_keeps_the_last_data(self):
        for document, source in (({"paths": {}}, self.PLACES + self.ACTIVITIES), (self.DOCUMENT, self.PLACES), (self.DOCUMENT, self.ACTIVITIES)):
            self.assertEqual(self.run_main(document, {"a.py": source}), (1, "last known"))

    def test_a_dry_run_keeps_the_last_data(self):
        self.assertEqual(self.run_main(self.DOCUMENT, {"a.py": self.PLACES + self.ACTIVITIES}, "--dry-run"), (0, "last known"))

    def test_no_answer_keeps_the_last_data(self):
        for error in (mood.RequestException("down"), OSError("no clone"), ValueError("not JSON")):
            self.assertEqual(self.run_main(error, {}), (1, "last known"))

    def test_a_list_holding_anything_but_names_is_left_out(self):
        source = 'COLD_PLACES = ("Oslo", 3)\nODD_PLACES = 7\nACTIVITIES = (1, Activity("Walk", "outdoor", (4,)), Activity("Run", "outdoor", ("jog",)))\n'
        places, activities = mood.read_vocabulary({"a.py": source})
        self.assertEqual(places, {})
        self.assertEqual([activity["name"] for activity in activities], ["Run"])

    def test_the_notes_list_every_method_by_path(self):
        document = {"paths": {
            "/b": {"post": {"summary": "Sends"}, "get": {"summary": "Reads"}, "parameters": {}},
            "/a": {"delete": {"summary": "Removes"}, "put": {"summary": "Replaces"}, "patch": {"summary": "Changes"}},
        }}
        rows = [line.split() for line in mood.format_api_notes(document).splitlines() if line.startswith("  ")]
        self.assertEqual([row[:2] for row in rows], [["DELETE", "/a"], ["PATCH", "/a"], ["PUT", "/a"], ["GET", "/b"], ["POST", "/b"]])

    def sources(self, failing=""):
        """github_sources() against GitHub answering, with the address containing `failing` refused."""
        listing = [{"type": kind, "name": name, "download_url": f"https://raw.example/{name}"}
                   for kind, name in (("file", "a.py"), ("file", "notes.txt"), ("dir", "old.py"))]

        def get(url, **_):
            def raise_for_status():
                if failing and failing in url:
                    raise mood.RequestException("HTTP 500")
            return SimpleNamespace(raise_for_status=raise_for_status, json=lambda: listing, text="x = 1")

        with patch.object(mood, "http", SimpleNamespace(get=get)):
            return mood.github_sources("me/app", None, None)

    def test_only_python_files_are_read_from_the_repository(self):
        self.assertEqual(self.sources(), {"a.py": "x = 1"})

    def test_an_error_page_is_never_read_as_a_listing_a_module_or_the_service(self):
        for failing in ("api.github.com", "raw.example"):
            with self.assertRaises(mood.RequestException):
                self.sources(failing)

        def refuse():
            raise mood.RequestException("HTTP 503")

        answer = SimpleNamespace(raise_for_status=refuse, json=lambda: self.DOCUMENT)
        with patch.object(mood, "http", SimpleNamespace(get=lambda *_, **__: answer)), self.assertRaises(mood.RequestException):
            mood.read_openapi("https://api.example")

    def test_a_module_that_cannot_be_parsed_is_skipped(self):
        self.assertEqual(mood.read_vocabulary({"a.py": "def ("}), ({}, []))


class Retries(unittest.TestCase):
    def test_retries_only_what_a_second_try_can_fix(self):
        retry = sync_http.RETRY
        for status in (429, 500, 502, 503, 504):
            self.assertTrue(retry.is_retry("GET", status), status)
        for status in (401, 403, 404, 409, 422):
            self.assertFalse(retry.is_retry("GET", status), status)
        # The read-only GraphQL query is a POST
        self.assertTrue(retry.is_retry("POST", 502))
        self.assertFalse(retry.is_retry("DELETE", 502))

    def test_tries_a_few_times_and_never_waits_long(self):
        retry = sync_http.RETRY
        self.assertEqual(retry.total, 3)
        self.assertLessEqual(retry.backoff_max, 30)
        self.assertTrue(retry.respect_retry_after_header)

    def test_every_https_request_goes_through_the_retrying_adapter(self):
        adapter = sync_http.new_session().get_adapter("https://api.github.com/")
        self.assertIs(adapter.max_retries, sync_http.RETRY)

    def test_every_script_uses_the_shared_session(self):
        self.assertIs(languages.http, sync_http.http)
        self.assertIs(mood.http, sync_http.http)
        self.assertIs(activity.http, sync_http.http)
        self.assertIs(projects.GitHub(None).http, sync_http.http)


class Icons(unittest.TestCase):
    def test_the_hand_set_icons_are_skills_on_linkedin(self):
        self.assertEqual(set(languages.BASE_ICONS.values()), {"AWS", "Linux", "Git", "GitHub"})


class ScanningRepositories(Quiet):
    """What the languages script prints lands in public workflow logs, and a gap in it would shrink the README."""

    def repo(self, **over):
        return {"name": "diary", "full_name": "me/diary", "private": False, "fork": False, "owner": {"login": "me"}, **over}

    def scan(self, repos, outcome):
        fetcher = languages.GitHubLanguageFetcher("me")
        fetcher.fetch_repositories = lambda: repos

        def scan_repository(repo):
            if isinstance(outcome, Exception):
                raise outcome
            return outcome

        fetcher.scan_repository = scan_repository
        fetcher.fetch_all_languages()

    def failure(self, status):
        return languages.RequestException("https://api.github.com/repos/me/diary", response=SimpleNamespace(status_code=status))

    def test_a_private_repository_is_never_named(self):
        self.scan([self.repo(private=True)], ({"Python": 1}, {}))
        self.assertIn("(private repository)", self.printed.getvalue())
        self.assertNotIn("diary", self.printed.getvalue())

    def test_a_private_repository_that_fails_is_not_named_either(self):
        with self.assertRaises(SystemExit) as stopped:
            self.scan([self.repo(private=True)], self.failure(500))
        self.assertNotIn("diary", str(stopped.exception.code) + self.printed.getvalue())

    def test_an_empty_repository_is_skipped(self):
        for status in (404, 409):
            self.scan([self.repo()], self.failure(status))
        self.assertIn("diary: empty", self.printed.getvalue())

    def test_any_other_failure_stops_the_run(self):
        with self.assertRaises(SystemExit):
            self.scan([self.repo()], self.failure(403))

    def test_forks_and_other_peoples_repositories_are_left_out(self):
        batch = [self.repo(), self.repo(name="fork", fork=True), self.repo(name="theirs", owner={"login": "them"})]
        fetcher = languages.GitHubLanguageFetcher("me")
        fetcher._get = lambda url, **_: SimpleNamespace(json=lambda: batch)
        self.assertEqual([repo["name"] for repo in fetcher.fetch_repositories()], ["diary"])

    def test_a_file_that_is_gone_is_skipped_and_any_other_failure_is_not(self):
        fetcher = languages.GitHubLanguageFetcher("me")

        def answer(status):
            def raise_for_status():
                if status >= 400:
                    raise languages.RequestException("failed")

            return lambda *_, **__: SimpleNamespace(status_code=status, text="{}", raise_for_status=raise_for_status)

        repo = self.repo(default_branch="main")
        with patch.object(languages.http, "get", answer(404)):
            self.assertIsNone(fetcher.fetch_file(repo, "package.json"))
        with patch.object(languages.http, "get", answer(500)), self.assertRaises(languages.RequestException):
            fetcher.fetch_file(repo, "package.json")


class ActivityCard(unittest.TestCase):
    def card(self, day="2026-11-30", count=1, level="FOURTH_QUARTILE"):
        return activity.render({
            "pullRequests": {"totalCount": 3},
            "repositories": {"totalCount": 31},
            "contributionsCollection": {
                "totalCommitContributions": 1200,
                "restrictedContributionsCount": 34,
                "contributionCalendar": {
                    "totalContributions": 2000,
                    "weeks": [{"contributionDays": [{"date": day, "contributionCount": count, "contributionLevel": level}]}],
                },
            },
        })

    def test_commits_count_the_private_ones_too(self):
        self.assertIn(">1,234<", self.card())

    def test_the_week_starts_on_sunday_as_on_the_profile_page(self):
        for day, row in (("2026-11-29", 0), ("2026-11-30", 1), ("2026-12-05", 6)):
            y = activity.GRID_TOP + row * activity.STEP
            self.assertRegex(self.card(day), rf'y="{y}"[^>]*><title>{day}:')

    def test_a_shade_github_adds_later_is_drawn_as_an_empty_day(self):
        self.assertRegex(self.card(level="SOMETHING_NEW"), r'fill="#131c1c"><title>2026-11-30')

    def test_one_contribution_is_not_plural(self):
        self.assertIn("2026-11-30: 1 contribution<", self.card())
        self.assertIn("2026-11-30: 2 contributions<", self.card(count=2))


class DrawingTheCard(Quiet):
    """A whole run of the activity card script."""

    def run_with(self, status, payload, *args):
        def raise_for_status():
            if status >= 400:
                raise activity.RequestException("failed", response=SimpleNamespace(status_code=status))

        where = self.enterContext(tempfile.TemporaryDirectory())
        self.card = Path(where, "activity.svg")
        answer = SimpleNamespace(raise_for_status=raise_for_status, json=lambda: payload)
        with (
            patch.object(activity, "http", SimpleNamespace(post=lambda *_, **__: answer)),
            patch.object(sys, "argv", ["activity_card_script.py", "--token", "t", "--output", str(self.card), *args]),
        ):
            return activity.main()

    def weeks(self, *sundays):
        return [{"contributionDays": [{"date": day, "contributionCount": 1, "contributionLevel": "NONE"}]} for day in sundays]

    def answer(self, *sundays):
        return {"data": {"user": {
            "pullRequests": {"totalCount": 3}, "repositories": {"totalCount": 31},
            "contributionsCollection": {"totalCommitContributions": 1, "restrictedContributionsCount": 1,
                                        "contributionCalendar": {"totalContributions": 5, "weeks": self.weeks(*sundays)}},
        }}}

    def test_a_good_answer_is_drawn(self):
        self.assertEqual(self.run_with(200, self.answer("2026-11-29")), 0)
        self.assertIn("<svg", self.card.read_text(encoding="utf-8"))

    def test_a_refused_or_failed_request_draws_nothing_and_fails_the_step(self):
        self.assertEqual(self.run_with(401, self.answer("2026-11-29")), 1)
        self.assertFalse(self.card.exists())

    def test_an_answer_with_errors_draws_nothing_even_with_data_in_it(self):
        with self.assertRaises(SystemExit):
            self.run_with(200, {**self.answer("2026-11-29"), "errors": [{"message": "rate limited"}]})
        self.assertFalse(self.card.exists())

    def test_without_a_token_nothing_is_asked(self):
        self.assertEqual(self.run_with(200, self.answer("2026-11-29"), "--token", ""), 1)
        self.assertFalse(self.card.exists())

    def test_a_dry_run_draws_nothing(self):
        self.assertEqual(self.run_with(200, self.answer("2026-11-29"), "--dry-run"), 0)
        self.assertFalse(self.card.exists())

    def test_a_month_is_named_where_it_starts_but_not_in_a_cramped_first_or_last_column(self):
        self.run_with(200, self.answer("2026-09-27", "2026-10-04", "2026-10-11", "2026-11-01", "2026-11-29", "2026-12-06"))
        card = self.card.read_text(encoding="utf-8")
        self.assertEqual([month for month in activity.MONTHS if f">{month}<" in card], ["Oct", "Nov"])


class ReadingRepositories(unittest.TestCase):
    """What the languages script asks GitHub for, and what it takes from the answers."""

    def listing(self, count, **kwargs):
        fetcher = languages.GitHubLanguageFetcher("me", **kwargs)
        repos = [{"name": f"r{n}", "fork": False, "private": n == 0, "owner": {"login": "Me"}} for n in range(count)]
        asked = []

        def get(url, per_page, page, **_):
            asked.append(url)
            return SimpleNamespace(json=lambda: repos[(page - 1) * per_page:page * per_page])

        fetcher._get = get
        return fetcher, fetcher.fetch_repositories(), asked

    def test_every_page_is_read(self):
        fetcher, repos, asked = self.listing(250)
        self.assertEqual((len(repos), len(asked), fetcher.private_count), (250, 3, 1))

    def test_private_repositories_are_asked_for_only_when_wanted(self):
        self.assertEqual(self.listing(1)[2], ["https://api.github.com/users/me/repos"])
        self.assertEqual(self.listing(1, token="t", include_private=True)[2], ["https://api.github.com/user/repos"])

    def test_a_failed_listing_stops_the_run(self):
        fetcher = languages.GitHubLanguageFetcher("me")
        fetcher._get = lambda *_, **__: (_ for _ in ()).throw(languages.RequestException("down"))
        with self.assertRaises(SystemExit):
            fetcher.fetch_repositories()

    def test_vendored_files_are_not_mine_and_a_repository_is_not_read_without_end(self):
        paths = ["node_modules/x/package.json", "vendor/y/package.json", *(f"app{n}/package.json" for n in range(20))]
        fetcher = languages.GitHubLanguageFetcher("me")
        tree = {"tree": [{"path": path, "type": "blob"} for path in paths]}
        fetcher._get = lambda url, **_: SimpleNamespace(json=lambda: tree if "/git/trees/" in url else {"Python": 1})
        read = []
        fetcher.fetch_file = lambda repo, path: read.append(path) or "{}"
        fetcher.scan_repository({"languages_url": "l", "url": "u", "default_branch": "main"})
        self.assertEqual(read, [f"app{n}/package.json" for n in range(languages.MAX_MANIFESTS_PER_REPO)])


class UpdatingTheToolbox(Quiet):
    """A whole run of the languages script."""

    README = "".join(f"{marker}\n" for marker in (
        languages.STACK_START_MARKER, "old", languages.STACK_END_MARKER, languages.START_MARKER, "old", languages.END_MARKER))

    def run_with(self, found, previous, *args):
        where = self.enterContext(tempfile.TemporaryDirectory())
        self.readme, self.data = Path(where, "README.md"), Path(where, "stack.json")
        self.readme.write_text(self.README, encoding="utf-8")
        if previous:
            self.data.write_text(json.dumps(previous), encoding="utf-8")

        def fetch(fetcher):
            fetcher.repo_count = 1
            for name in found:
                fetcher.language_bytes[name] += 10
                fetcher.language_repos[name] += 1
            return list(found)

        argv = ["languages_update_script.py", "--token", "", "--readme", str(self.readme), "--data", str(self.data), *args]
        with patch.object(languages.GitHubLanguageFetcher, "fetch_all_languages", fetch), patch.object(sys, "argv", argv):
            return languages.main()

    def test_the_date_moves_only_when_something_changed(self):
        self.assertEqual(self.run_with(["Python"], None), 0)
        first = json.loads(self.data.read_text(encoding="utf-8"))
        old = {**first, "updated": "2026-01-01"}
        self.run_with(["Python"], old)
        self.assertEqual(json.loads(self.data.read_text(encoding="utf-8")), old)
        self.run_with(["Python", "C"], old)
        self.assertNotEqual(json.loads(self.data.read_text(encoding="utf-8"))["updated"], "2026-01-01")

    def test_nothing_found_fails_the_step_and_writes_nothing(self):
        self.assertEqual(self.run_with([], None), 1)
        self.assertEqual(self.readme.read_text(encoding="utf-8"), self.README)
        self.assertFalse(self.data.exists())

    def test_a_dry_run_writes_nothing(self):
        self.assertEqual(self.run_with(["Python"], None, "--dry-run"), 0)
        self.assertEqual(self.readme.read_text(encoding="utf-8"), self.README)
        self.assertFalse(self.data.exists())

    def test_private_repositories_need_a_token(self):
        self.assertEqual(self.run_with(["Python"], None, "--include-private"), 1)
        self.assertFalse(self.data.exists())


class ReadingAClone(unittest.TestCase):
    """--local, against a real git repository."""

    PROJECT = {"repo": "Me/App", "folder": "app"}

    def git(self, *args, date="2026-11-27T10:00:00Z"):
        env = {**os.environ, "GIT_AUTHOR_DATE": date, "GIT_COMMITTER_DATE": date, "GIT_CONFIG_GLOBAL": os.devnull}
        subprocess.run(["git", "-C", self.clone, "-c", "user.name=t", "-c", "user.email=t@example.com", *args], check=True, capture_output=True, env=env)

    def commit(self, subject, date):
        self.git("commit", "--allow-empty", "-m", subject, date=date)
        return subprocess.run(["git", "-C", self.clone, "rev-parse", "HEAD"], check=True, capture_output=True, text=True).stdout.strip()

    def setUp(self):
        self.root = self.enterContext(tempfile.TemporaryDirectory())
        self.clone = os.path.join(self.root, "a-folder-named-anything")
        os.mkdir(self.clone)
        self.git("init", "-b", "main")
        self.git("remote", "add", "origin", "git@github.com:me/app.git")
        self.first = self.commit("First", "2026-11-20T10:00:00Z")
        self.second = self.commit("Second", "2026-11-27T23:30:00Z")
        self.reader = projects.Local(self.root)

    def test_a_clone_is_found_by_its_remote_whatever_its_folder_is_called(self):
        read = self.reader.read(self.PROJECT)
        self.assertEqual((read["head"], read["started"], read["updated"], read["commits"]), (self.second, "2026-11-20", "2026-11-27", 2))
        self.assertEqual([entry["subject"] for entry in read["recent"]], ["Second", "First"])
        self.assertIsNone(read["private"])
        with self.assertRaises(projects.NoClone):
            self.reader.read({"repo": "me/other", "folder": "other"})

    def test_a_mark_can_name_any_commit_in_full_or_short(self):
        self.assertEqual(self.reader.commit(self.PROJECT, self.first[:8]), {"head": self.first, "updated": "2026-11-20"})

    def test_a_name_that_is_no_commit_is_refused(self):
        for name in ("0" * 40, "--output=x", "main:README.md"):
            with self.assertRaises(projects.Unavailable, msg=name):
                self.reader.commit(self.PROJECT, name)

    def test_what_is_new_since_a_mark_and_not_committed_is_counted(self):
        Path(self.clone, "draft").write_text("x", encoding="utf-8")
        self.assertEqual(
            self.reader.since(self.PROJECT, self.first), {"uncommitted": 1, "new": ["Second"], "count": 1, "head": self.second}
        )

    def test_a_clone_says_how_far_an_older_commit_is_behind_the_mark(self):
        self.assertEqual(self.reader.behind(self.PROJECT, self.second, self.first), 1)
        self.assertEqual(self.reader.behind(self.PROJECT, self.first, self.second), 0)
        self.assertEqual(self.reader.behind(self.PROJECT, "0" * 40, self.first), 0)
        self.git("checkout", "-q", "--orphan", "other")
        elsewhere = self.commit("Elsewhere", "2026-11-28T10:00:00Z")
        self.assertEqual(self.reader.behind(self.PROJECT, self.second, elsewhere), 0)

    def test_a_mark_the_clone_does_not_have_is_said_to_be_lost(self):
        self.assertTrue(self.reader.since(self.PROJECT, "0" * 40)["lost"])


class FollowingRailway(unittest.TestCase):
    """The workflow's own script for the railway job, run as the runner runs it (bash -e) with gh, curl and sleep standing in."""

    SHA = "a" * 40

    def setUp(self):
        workflow = (Path(__file__).resolve().parent.parent / ".github/workflows/deploy.yml").read_text(encoding="utf-8")
        step = workflow.split("- name: Follow Railway's deploy of this commit\n", 1)[1]
        self.script = textwrap.dedent(step.split("run: |\n", 1)[1])
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    # Each call to gh takes the next line of its list: FAIL is an error from GitHub, and the last line repeats.
    # Bash functions, not files on the PATH, so sixty tries take no time.
    STAND_INS = """
        gh() {
          local list=main lines
          case "$2" in */statuses*) list=statuses;; esac
          mapfile -t lines < "$HERE/$list"
          [ ${#lines[@]} -eq 1 ] || printf '%s\\n' "${lines[@]:1}" > "$HERE/$list"
          [ "${lines[0]}" != FAIL ] || return 1
          echo "${lines[0]}"
        }
        curl() { :; }
        sleep() { :; }
    """

    def follow(self, statuses, main=SHA):
        (self.folder / "statuses").write_text("\n".join(statuses) + "\n", encoding="utf-8")
        (self.folder / "main").write_text(main + "\n", encoding="utf-8")
        env = {"PATH": os.environ["PATH"], "HERE": str(self.folder), "SHA": self.SHA,
               "GITHUB_REPOSITORY": "owner/name", "SITE": "https://example.invalid/"}
        done = subprocess.run(["bash", "-e", "-c", textwrap.dedent(self.STAND_INS) + self.script], env=env, capture_output=True, text=True)
        return done.returncode, done.stdout

    def test_a_deploy_that_succeeds_passes(self):
        code, said = self.follow(["none", "pending", "success"])
        self.assertEqual(code, 0)
        self.assertIn("Railway deployed this commit", said)

    def test_github_failing_to_answer_once_is_asked_again(self):
        code, said = self.follow(["pending", "FAIL", "success"])
        self.assertEqual(code, 0)
        self.assertIn("Railway deployed this commit", said)

    def test_a_failed_deploy_fails_the_run(self):
        code, said = self.follow(["pending", "failure"])
        self.assertEqual(code, 1)
        self.assertIn("::error title=Railway deploy failed::", said)

    def test_no_result_at_all_fails_the_run_and_says_so(self):
        for statuses, main in ((["pending"], self.SHA), (["FAIL"], "FAIL")):
            with self.subTest(statuses=statuses):
                code, said = self.follow(statuses, main)
                self.assertEqual(code, 1)
                self.assertIn("::error title=Railway did not report::", said)

    def test_a_deploy_cancelled_for_a_newer_commit_is_not_a_failure(self):
        self.assertEqual(self.follow(["cancelled"], "b" * 40)[0], 0)
        self.assertEqual(self.follow(["cancelled"])[0], 1)


class WritingTheToolbox(unittest.TestCase):
    """What the languages script writes into the README and the site's data."""

    def setUp(self):
        self.fetcher = fetcher = languages.GitHubLanguageFetcher("me")
        fetcher.repo_count = 3
        fetcher.language_bytes.update({"Python": 6000, "C": 3000, "Shell": 900, "Dockerfile": 100})
        fetcher.language_repos.update({"Python": 2, "C": 1, "Shell": 1, "Dockerfile": 1})
        for name, info, repos in (("FastAPI", ("Backend", "fastapi"), 2), ("pytest", ("Testing", None), 2), ("Django", ("Backend", "django"), 1)):
            fetcher.tool_info[name] = info
            fetcher.tool_repos[name] = repos

    def test_build_files_are_not_languages(self):
        curated = self.fetcher.get_curated_languages(list(self.fetcher.language_repos.elements()))
        self.assertEqual(curated, ["Python", "C"])
        self.assertEqual([entry["name"] for entry in self.fetcher.build_data()["languages"]], ["Python", "C", "Shell"])

    def test_the_chart_shares_add_up_over_the_languages_shown(self):
        chart = self.fetcher.format_chart_for_readme(["C", "Python"])
        self.assertIn('"Python · 66.7%" : 5.9', chart)
        self.assertIn('"C · 33.3%" : 2.9', chart)
        self.assertLess(chart.index("Python"), chart.index('"C'))

    def chart_colours(self, sizes):
        self.fetcher.language_bytes = languages.Counter(sizes)
        chart = self.fetcher.format_chart_for_readme(list(sizes)).splitlines()
        theme = json.loads(chart[1].removeprefix("%%{init: ").removesuffix("}%%"))["themeVariables"]
        names = [line.split('"')[1].split(" · ")[0] for line in chart[3:-1]]
        return theme, {name: theme[f"pie{rank}"] for rank, name in enumerate(names, 1)}

    def test_a_language_keeps_its_chart_colour_when_the_order_changes(self):
        theme, first = self.chart_colours({"Python": 9, "C": 5, "Zig": 1})
        _, later = self.chart_colours({"Python": 1, "C": 5, "Zig": 9})
        self.assertEqual(first, later)
        self.assertEqual(len(set(first.values())), 3)
        self.assertEqual(theme["pieOpacity"], "1")

    def test_no_two_chart_slices_share_a_colour_and_the_smallest_are_grouped(self):
        many = {f"Lang{number}": 100 - number for number in range(9)} | {"Python": 1, "Ruby": 2, "Empty": 0}
        _, colours = self.chart_colours(many)
        self.assertEqual(len(colours), 8)
        self.assertEqual(len(set(colours.values())), 8)
        self.assertEqual(colours["Other"], languages.OTHER_COLOUR)
        # Exactly as many languages as colours: each keeps its own name
        self.assertEqual(list(self.chart_colours({f"Lang{n}": 9 - n for n in range(8)})[1]), [f"Lang{n}" for n in range(8)])
        self.assertNotIn("Empty", self.chart_colours({"Python": 2, "Empty": 0})[1])

    def test_every_chart_colour_stands_out_on_github_in_light_and_dark(self):
        def light(colour):
            red, green, blue = ((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
                                for c in (int(colour[at:at + 2], 16) / 255 for at in (1, 3, 5)))
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue

        for colour in (*languages.CHART_COLOURS, languages.OTHER_COLOUR):
            for page in ("#ffffff", "#0d1117"):
                dark, bright = sorted((light(colour), light(page)))
                self.assertGreaterEqual((bright + 0.05) / (dark + 0.05), 3, f"{colour} on {page}")

    def test_tools_are_grouped_with_the_most_used_first(self):
        self.assertEqual(self.fetcher.tools_by_category(), [("Backend", ["FastAPI", "Django"]), ("Testing", ["pytest"])])

    def test_private_repositories_are_mentioned_only_when_they_were_counted(self):
        self.assertIn("from 3 public repositories", self.fetcher.format_stack_for_readme(["Python"], "2026-11-30"))
        self.fetcher.private_count = 1
        self.assertIn("from 3 repositories (public and private)", self.fetcher.format_stack_for_readme(["Python"], "2026-11-30"))
        self.assertTrue(self.fetcher.build_data()["includesPrivate"])
        self.fetcher.private_count = 0
        self.assertFalse(self.fetcher.build_data()["includesPrivate"])

    def test_the_list_of_languages_is_kept_short(self):
        names = [f"Language {number}" for number in range(20)]
        self.assertEqual(len(self.fetcher.get_curated_languages(names, 5)), 5)

    def test_the_icons_are_languages_then_tools_that_have_one_each_once(self):
        self.fetcher.tool_info["Python tool"] = ("Testing", "python")
        entries = self.fetcher.icon_entries(["Python"])
        self.assertEqual([icon for icon, *_ in entries], ["python", "bash", "fastapi", "django", *languages.BASE_ICONS])
        self.assertEqual(entries[0][1], "Python")

    def test_a_readme_missing_a_marker_is_left_alone(self):
        with tempfile.TemporaryDirectory() as folder, redirect_stdout(io.StringIO()):
            readme = Path(folder, "README.md")
            readme.write_text("[a]\nold\n[/a]\n", encoding="utf-8")
            self.assertFalse(languages.update_readme(readme, [("[a]", "[/a]", "new"), ("[b]", "[/b]", "new")]))
            self.assertEqual(readme.read_text(encoding="utf-8"), "[a]\nold\n[/a]\n")
            self.assertTrue(languages.update_readme(readme, [("[a]", "[/a]", "new")]))
            self.assertEqual(readme.read_text(encoding="utf-8"), "[a]\nnew\n[/a]\n")


if __name__ == "__main__":
    unittest.main()
