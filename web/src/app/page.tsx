import { prisma } from "@/lib/prisma";
import { describeSpecialNumber, formatNumber, getWaveColor, inferYearFromIssue } from "@/lib/marksix";
import { strategyMeta } from "@/lib/strategies";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function parseJsonArray(text: string): number[] {
  try {
    return JSON.parse(text) as number[];
  } catch {
    return [];
  }
}

function parseZodiacSummary(text: string | null): { primary: string[]; secondary: string[] } | null {
  if (!text) {
    return null;
  }
  try {
    const parsed = JSON.parse(text) as { primary?: unknown; secondary?: unknown };
    if (Array.isArray(parsed.primary) && Array.isArray(parsed.secondary)) {
      return {
        primary: parsed.primary.filter((value): value is string => typeof value === "string"),
        secondary: parsed.secondary.filter((value): value is string => typeof value === "string"),
      };
    }
  } catch {
    return null;
  }
  return null;
}

function waveClassName(number: number): string {
  const wave = getWaveColor(number);
  if (wave === "红波") {
    return "ball-red";
  }
  if (wave === "蓝波") {
    return "ball-blue";
  }
  return "ball-green";
}

export default async function HomePage() {
  const recentDraws = await prisma.draw.findMany({
    where: { source: { startsWith: "xinao_" } },
    orderBy: { drawDate: "desc" },
    take: 8,
  });
  const latestDraw = recentDraws[0] ?? null;

  const latestPendingIssue = await prisma.predictionRun.findFirst({
    where: { status: "PENDING", issueNo: { startsWith: "20" } },
    orderBy: [{ issueNo: "desc" }, { createdAt: "desc" }],
    select: { issueNo: true },
  });

  const pendingRuns = latestPendingIssue
    ? await prisma.predictionRun.findMany({
      where: {
        status: "PENDING",
        issueNo: latestPendingIssue.issueNo,
      },
      include: { picks: { orderBy: { rank: "asc" } } },
      orderBy: { createdAt: "asc" },
    })
    : [];

  const latestIssueYear = latestDraw ? inferYearFromIssue(latestDraw.issueNo, latestDraw.drawDate.getUTCFullYear()) : null;

  return (
    <section className="stack">
      <div className="hero">
        <div className="hero-copy">
          <p className="eyebrow">新澳门六合彩 · 生肖预测</p>
          <h2>新澳门六合彩预测看板</h2>
          <div className="scheme-list">
            <p className="scheme-item">
              <strong>加减频率生肖主策略：</strong>
              取最新一期六个正码两两加减并统计生肖频次；刚开特码生肖和近期过热的平码生肖降权，分为主攻三肖、次选三肖。
            </p>
            <p className="scheme-item">
              <strong>生肖号码方案：</strong>
              依据生肖热度、遗漏周期和历史转移节奏，筛选下期更可能出现的生肖特别号池。
            </p>
            <p className="scheme-item">
              <strong>热门号码方案：</strong>
              聚焦近期高频特别号，以及与正码联动明显的热门候选号码。
            </p>
            <p className="scheme-item">
              <strong>冷门号码方案：</strong>
              重点关注长遗漏、低热度但具备回补条件的特别号码。
            </p>
            <p className="scheme-item">
              <strong>综合方案：</strong>
              综合生肖、冷热、波色、分区与转移关系，形成平衡型特别号候选池。
            </p>
            <p className="scheme-item">
              <strong>生肖 + 号码综合：</strong>
              保留各策略独立结果，并将加减频率生肖、生肖号码、热门号码和冷门号码按名次等权融合，单独复盘。
            </p>
          </div>
        </div>

        {latestDraw ? (
          <div className="hero-card">
            <p className="kv">最近一期</p>
            <h3 className="issue-title">{latestDraw.issueNo}</h3>
            <p className="kv compact-line">{latestDraw.drawDate.toISOString().slice(0, 10)}</p>
            <p className="numbers-inline">
              正码 {parseJsonArray(latestDraw.numbersJson).map(formatNumber).join(" ")}
            </p>
            {latestIssueYear ? (
              <p className="special-chip">特别号 {describeSpecialNumber(latestDraw.specialNumber, latestIssueYear)}</p>
            ) : null}
          </div>
        ) : (
          <div className="hero-card">
            <p className="kv">暂无历史数据</p>
            <p className="kv">先执行 <code>npm run bootstrap:history</code> 完成初始化。</p>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>近期开奖记录</h3>
            <p className="kv">数据每日自动同步；完整开奖记录可查看历史数据页。</p>
          </div>
          <a className="badge" href="/history">查看全部历史 →</a>
        </div>
        {recentDraws.length > 0 ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>期号</th>
                  <th>开奖日期</th>
                  <th>平码</th>
                  <th>特码 / 生肖</th>
                </tr>
              </thead>
              <tbody>
                {recentDraws.map((draw) => {
                  const year = inferYearFromIssue(draw.issueNo, draw.drawDate.getUTCFullYear());
                  return (
                    <tr key={draw.id}>
                      <td>{draw.issueNo}</td>
                      <td>{draw.drawDate.toISOString().slice(0, 10)}</td>
                      <td>
                        <div className="history-balls">
                          {parseJsonArray(draw.numbersJson).map((number) => (
                            <span key={number} className={`history-ball ${waveClassName(number)}`}>
                              {formatNumber(number)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className={`history-ball history-special ${waveClassName(draw.specialNumber)}`}>
                          {describeSpecialNumber(draw.specialNumber, year)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="kv">尚无开奖记录。部署后请执行一次首次数据同步。</p>
        )}
      </div>

      {latestPendingIssue ? (
        <div className="section-head">
          <div>
            <h3 className="issue-title">下期预测：{latestPendingIssue.issueNo}</h3>
          </div>
          <p className="kv section-copy">加减频率生肖为默认主策略，其他号码策略继续保留并可复盘。</p>
        </div>
      ) : null}

      <div className="card">
        <div className="card-head">
          <div>
            <h3>指标说明</h3>
            <p className="kv">页面里出现的分值都是模型内部的相对强弱指标，用来做排序参考，不等于真实开奖概率。</p>
          </div>
          <span className="badge">参数解释</span>
        </div>
        <div className="metric-grid">
          <article className="metric-card">
            <strong>热度</strong>
            <p className="kv">某号码或某生肖在最近历史中特别号出现得有多活跃，数值越高表示近期越常见。</p>
          </article>
          <article className="metric-card">
            <strong>转移</strong>
            <p className="kv">根据历史期次节奏，上一种状态过后接着出现该号码或生肖的相对强度，不是百分比概率。</p>
          </article>
          <article className="metric-card">
            <strong>遗漏</strong>
            <p className="kv">该号码或生肖距离上一次作为特别号出现已经隔了多久，越高通常代表越久没出。</p>
          </article>
          <article className="metric-card">
            <strong>综合分</strong>
            <p className="kv">把热度、遗漏、转移、波色、分区和正码联动等指标加权后的总分，用来给候选号排序。</p>
          </article>
          <article className="metric-card">
            <strong>主号联动</strong>
            <p className="kv">某号码近期在正码 6 个号码中出现得有多频繁，用来观察它与特别号的联动倾向。</p>
          </article>
          <article className="metric-card">
            <strong>波色 / 分区</strong>
            <p className="kv">波色是红波、蓝波、绿波；分区是 1-10、11-20 等区段，用来衡量近期结构是否失衡。</p>
          </article>
        </div>
      </div>

      <div className="grid">
        {pendingRuns.map((run) => (
          <article key={run.id} className="card">
            <div className="card-head">
              <h3>{strategyMeta[run.strategy as keyof typeof strategyMeta]?.name ?? run.strategy}</h3>
              <span className="badge">{run.picks.length} 个候选</span>
            </div>
            <p className="kv">{strategyMeta[run.strategy as keyof typeof strategyMeta]?.description}</p>
            <p className="kv">目标期号: {run.issueNo}</p>
            {parseZodiacSummary(run.summaryJson) ? (
              <div className="zodiac-summary">
                <p><strong>主攻三肖：</strong>{parseZodiacSummary(run.summaryJson)?.primary.join("、")}</p>
                <p><strong>次选三肖：</strong>{parseZodiacSummary(run.summaryJson)?.secondary.join("、")}</p>
                <p><strong>六肖：</strong>{[...(parseZodiacSummary(run.summaryJson)?.primary ?? []), ...(parseZodiacSummary(run.summaryJson)?.secondary ?? [])].join("、")}</p>
              </div>
            ) : null}
            <div className="numbers">
              {run.picks.map((pick) => (
                <span key={pick.id} className={`ball ${waveClassName(pick.number)}`} title={pick.reason}>
                  {String(pick.number).padStart(2, "0")}
                </span>
              ))}
            </div>
            <div className="reason-list">
              {run.picks.slice(0, 6).map((pick) => (
                <div key={pick.id} className="reason-item">
                  <span className="reason-order">{pick.rank}</span>
                  <span className={`reason-ball ${waveClassName(pick.number)}`}>
                    {String(pick.number).padStart(2, "0")}
                  </span>
                  <p className="kv reason-copy">{pick.reason}</p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>

      {pendingRuns.length === 0 ? (
        <div className="empty-state">
          <p>还没有待开奖预测结果。</p>
          <p className="kv">可调用 <code>POST /api/predictions/generate</code> 或先执行一次同步任务。</p>
        </div>
      ) : null}
    </section>
  );
}
