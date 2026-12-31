import unittest
from datetime import date, timedelta

import marksix_local as app


class XinaoFeatureTests(unittest.TestCase):
    def test_numeric_issue_and_2026_horse_mapping(self):
        self.assertEqual(app.normalize_issue_no("26/364"), "2026364")
        self.assertEqual(app.normalize_issue_no("2026364"), "2026364")
        self.assertEqual(
            [app._zodiac_for_number(number, 2026) for number in (1, 13, 25, 37, 49)],
            ["马"] * 5,
        )

    def test_add_sub_strategy_selects_six_zodiacs_in_groups_of_three(self):
        draws = [[1, 9, 17, 25, 33, 41] for _ in range(20)]
        picks, _, _, scores = app.generate_strategy(
            draws,
            "xinao_add_sub_zodiac_v1",
            target_issue_no="2026364",
            recent_specials=[1] * 20,
        )
        self.assertEqual(len(picks), 6)
        self.assertEqual(len({app._zodiac_for_number(pick[0], 2026) for pick in picks}), 6)
        self.assertEqual(sum("主攻生肖" in pick[3] for pick in picks), 3)
        self.assertEqual(sum("次选生肖" in pick[3] for pick in picks), 3)
        self.assertLess(len([number for number, score in scores.items() if score > -1000]), 31)

    def test_hybrid_strategy_combines_zodiac_and_number_rankings(self):
        draws = [[((issue * 7 + offset * 8) % 49) + 1 for offset in range(6)] for issue in range(30)]
        picks, special, _, scores = app.generate_strategy(
            draws,
            "hybrid_rank_v1",
            target_issue_no="2026365",
            recent_specials=[42] * 30,
        )
        self.assertEqual(len(picks), 6)
        self.assertEqual(len({pick[0] for pick in picks}), 6)
        self.assertNotIn(special, {pick[0] for pick in picks})
        self.assertEqual(set(scores), set(app.ALL_NUMBERS))
        self.assertTrue(all("名次融合" in pick[3] for pick in picks))

    def test_csv_import_prediction_and_review(self):
        first_date = date(2026, 1, 1)
        records = []
        for index in range(21):
            numbers = [((index * 7 + offset * 8) % 49) + 1 for offset in range(6)]
            special = ((index * 11 + 3) % 49) + 1
            records.append(
                app.DrawRecord(
                    issue_no=f"2026{index + 1:03d}",
                    draw_date=(first_date + timedelta(days=index)).isoformat(),
                    numbers=numbers,
                    special_number=special,
                )
            )
        csv_lines = ["期號,日期,1,2,3,4,5,6,特別號碼"]
        for record in records:
            short_issue = f"26/{int(record.issue_no[-3:]):03d}"
            csv_lines.append(
                f"{short_issue},{record.draw_date},{','.join(map(str, record.numbers))},{record.special_number}"
            )
        imported = app.parse_draw_csv_text("\n".join(csv_lines))
        self.assertEqual(len(imported), 21)
        self.assertEqual(imported[0].issue_no, "2026001")

        conn = app.connect_db(":memory:")
        try:
            app.init_db(conn)
            app.sync_from_records(conn, imported[:20], "xinao_history_csv")
            predicted_issue = app.generate_predictions(conn)
            self.assertEqual(predicted_issue, "2026021")
            app.sync_from_records(conn, [imported[20]], "xinao_history_csv")
            reviewed = app.review_issue(conn, predicted_issue)
            self.assertEqual(reviewed, len(app.STRATEGY_IDS))
            primary, secondary = app.get_zodiac_recommendation_for_run(
                conn,
                int(
                    conn.execute(
                        "SELECT id FROM prediction_runs WHERE issue_no=? AND strategy=?",
                        (predicted_issue, "xinao_add_sub_zodiac_v1"),
                    ).fetchone()["id"]
                ),
            )
            self.assertEqual(len(primary), 3)
            self.assertEqual(len(secondary), 3)
            hybrid_run = conn.execute(
                "SELECT id, status FROM prediction_runs WHERE issue_no=? AND strategy=?",
                (predicted_issue, "hybrid_rank_v1"),
            ).fetchone()
            self.assertIsNotNone(hybrid_run)
            self.assertEqual(hybrid_run["status"], "REVIEWED")
            self.assertEqual(
                conn.execute(
                    "SELECT COUNT(*) FROM prediction_pools WHERE run_id=?",
                    (hybrid_run["id"],),
                ).fetchone()[0],
                4,
            )
            conn.execute("DELETE FROM prediction_picks WHERE run_id=?", (hybrid_run["id"],))
            conn.execute("DELETE FROM prediction_pools WHERE run_id=?", (hybrid_run["id"],))
            conn.execute("DELETE FROM prediction_runs WHERE id=?", (hybrid_run["id"],))
            conn.commit()
            issues, runs = app.run_historical_backtest(conn, min_history=20)
            self.assertEqual((issues, runs), (1, 1))
            self.assertEqual(
                conn.execute(
                    "SELECT status FROM prediction_runs WHERE issue_no=? AND strategy=?",
                    (predicted_issue, "hybrid_rank_v1"),
                ).fetchone()["status"],
                "REVIEWED",
            )
        finally:
            conn.close()

    def test_api_parser_normalizes_issue(self):
        result = app.parse_official_json(
            {
                "data": [
                    {
                        "issueNo": "2026364",
                        "date": "2026-12-30",
                        "numbers": [1, 2, 3, 4, 5, 6],
                        "specialNumber": 7,
                    }
                ]
            }
        )
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0].issue_no, "2026364")

    def test_upstream_csv_headers_and_utf8_bom(self):
        csv_text = "\ufeff期号,开奖日期,平码1,平码2,平码3,平码4,平码5,平码6,特码,平码生肖,特码生肖\n"
        csv_text += "2026363,2026-12-29,37,40,46,25,1,9,7,马 兔 鸡 马 马 狗,鼠\n"
        records = app.parse_draw_csv_text(csv_text)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].issue_no, "2026363")
        self.assertEqual(records[0].numbers, [37, 40, 46, 25, 1, 9])
        self.assertEqual(records[0].special_number, 7)

    def test_public_api_chinese_fields(self):
        records = app.parse_official_json(
            {
                "data": [
                    {
                        "期号": "2026363",
                        "开奖日期": "2026-12-29",
                        "平码1": 37,
                        "平码2": 40,
                        "平码3": 46,
                        "平码4": 25,
                        "平码5": 1,
                        "平码6": 9,
                        "特码": 7,
                    }
                ]
            }
        )
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].numbers, [37, 40, 46, 25, 1, 9])
        self.assertEqual(records[0].special_number, 7)

    def test_api_opencode_fallback_fields(self):
        records = app.parse_official_json(
            {
                "data": [
                    {
                        "expect": "2026363",
                        "opentime": "2026-12-29",
                        "opencode": "37,40,46,25,1,9,7",
                    }
                ]
            }
        )
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0].numbers, [37, 40, 46, 25, 1, 9])
        self.assertEqual(records[0].special_number, 7)


if __name__ == "__main__":
    unittest.main()
