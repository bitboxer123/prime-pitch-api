import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FootballData1765900000000 implements MigrationInterface {
  name = 'FootballData1765900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "competition_type" AS ENUM ('league', 'cup')`);
    await queryRunner.query(`CREATE TYPE "match_status" AS ENUM ('scheduled', 'finished', 'postponed', 'cancelled')`);
    await queryRunner.query(
      `CREATE TYPE "import_job_status" AS ENUM ('pending', 'running', 'completed', 'completed_with_errors', 'failed')`,
    );

    await queryRunner.query(`
      CREATE TABLE "data_sources" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" varchar(64) NOT NULL,
        "name" varchar(120) NOT NULL,
        "url" varchar(255) NOT NULL,
        "license" varchar(64) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_data_sources_code" UNIQUE ("code")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "competitions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" varchar(32) NOT NULL,
        "name" varchar(120) NOT NULL,
        "country" varchar(80) NOT NULL,
        "type" "competition_type" NOT NULL,
        "source_id" uuid NOT NULL REFERENCES "data_sources"("id") ON DELETE RESTRICT,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_competitions_code" UNIQUE ("code")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "seasons" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "competition_id" uuid NOT NULL REFERENCES "competitions"("id") ON DELETE CASCADE,
        "label" varchar(16) NOT NULL,
        "start_date" date,
        "end_date" date,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_seasons_competition_label" UNIQUE ("competition_id", "label")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "teams" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "country" varchar(80) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_teams_country_name" UNIQUE ("country", "name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "matches" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "competition_id" uuid NOT NULL REFERENCES "competitions"("id") ON DELETE CASCADE,
        "season_id" uuid NOT NULL REFERENCES "seasons"("id") ON DELETE CASCADE,
        "home_team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE RESTRICT,
        "away_team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE RESTRICT,
        "kickoff_at" timestamptz NOT NULL,
        "kickoff_time_known" boolean NOT NULL DEFAULT true,
        "round" varchar(64),
        "round_number" smallint,
        "status" "match_status" NOT NULL,
        "home_score" smallint,
        "away_score" smallint,
        "home_score_half_time" smallint,
        "away_score_half_time" smallint,
        "source_id" uuid NOT NULL REFERENCES "data_sources"("id") ON DELETE RESTRICT,
        "external_id" varchar(255) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_matches_source_external" UNIQUE ("source_id", "external_id"),
        CONSTRAINT "CHK_matches_different_teams" CHECK ("home_team_id" <> "away_team_id"),
        CONSTRAINT "CHK_matches_scores" CHECK (
          ("home_score" IS NULL OR "home_score" >= 0) AND ("away_score" IS NULL OR "away_score" >= 0)
        )
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_matches_competition_season" ON "matches" ("competition_id", "season_id")`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_matches_season_id" ON "matches" ("season_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_matches_kickoff_at" ON "matches" ("kickoff_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_matches_status_kickoff" ON "matches" ("status", "kickoff_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_matches_home_team" ON "matches" ("home_team_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_matches_away_team" ON "matches" ("away_team_id")`);

    await queryRunner.query(`
      CREATE TABLE "import_jobs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "source_id" uuid REFERENCES "data_sources"("id") ON DELETE SET NULL,
        "status" "import_job_status" NOT NULL DEFAULT 'pending',
        "datasets" jsonb NOT NULL,
        "started_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "started_at" timestamptz,
        "finished_at" timestamptz,
        "processed_count" integer NOT NULL DEFAULT 0,
        "created_count" integer NOT NULL DEFAULT 0,
        "updated_count" integer NOT NULL DEFAULT 0,
        "skipped_count" integer NOT NULL DEFAULT 0,
        "error_count" integer NOT NULL DEFAULT 0,
        "error_message" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_import_jobs_status" ON "import_jobs" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_import_jobs_created_at" ON "import_jobs" ("created_at")`);

    await queryRunner.query(`
      CREATE TABLE "import_errors" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "job_id" uuid NOT NULL REFERENCES "import_jobs"("id") ON DELETE CASCADE,
        "dataset" varchar(64) NOT NULL,
        "line_number" integer,
        "raw_record" text,
        "message" varchar(500) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_import_errors_job_id" ON "import_errors" ("job_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "import_errors"`);
    await queryRunner.query(`DROP TABLE "import_jobs"`);
    await queryRunner.query(`DROP TABLE "matches"`);
    await queryRunner.query(`DROP TABLE "teams"`);
    await queryRunner.query(`DROP TABLE "seasons"`);
    await queryRunner.query(`DROP TABLE "competitions"`);
    await queryRunner.query(`DROP TABLE "data_sources"`);
    await queryRunner.query(`DROP TYPE "import_job_status"`);
    await queryRunner.query(`DROP TYPE "match_status"`);
    await queryRunner.query(`DROP TYPE "competition_type"`);
  }
}
