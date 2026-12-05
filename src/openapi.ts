import { BOARD_STATUSES } from "./board/types";

const BASE_JOB_PROPERTIES = {
  id:       { type: "string", example: "a3f9c021", description: "SHA-256 前 8 碼" },
  title:    { type: "string", example: "前端工程師" },
  company:  { type: "string", example: "範例公司" },
  location: { type: "string", example: "台北市" },
  salary:   { type: "string", example: "60,000–90,000" },
  date:     { type: "string", example: "2026/04/01" },
  url:      { type: "string", example: "https://www.yourator.co/companies/example/jobs/12345" },
  page:     { type: "number", example: 1 },
  source:   { type: "string", enum: ["yourator", "taiwanjobs"], example: "yourator" },
};

const BASE_JOB_SCHEMA = { type: "object", properties: BASE_JOB_PROPERTIES };

const STORED_JOB_SCHEMA = {
  type: "object",
  properties: {
    ...BASE_JOB_PROPERTIES,
    keywords:    { type: "array", items: { type: "string" }, example: ["前端工程師", "Vue"], description: "曾經爬到此職缺的關鍵字" },
    firstSeenAt: { type: "string", example: "2026-12-01T08:00:00.000Z" },
    lastSeenAt:  { type: "string", example: "2026-12-02T08:00:00.000Z" },
  },
};

const BOARD_STATUS_SCHEMA = { type: "string", enum: [...BOARD_STATUSES], example: "applied" };

const BOARD_JOB_SNAPSHOT_SCHEMA = {
  type: "object",
  required: ["title", "company", "location", "salary", "url", "source"],
  properties: {
    title:    { type: "string", example: "前端工程師" },
    company:  { type: "string", example: "範例公司" },
    location: { type: "string", example: "台北市" },
    salary:   { type: "string", example: "60,000–90,000" },
    url:      { type: "string", example: "https://www.yourator.co/companies/example/jobs/12345" },
    source:   { type: "string", example: "yourator" },
  },
};

const BOARD_CARD_SCHEMA = {
  type: "object",
  properties: {
    id:        { type: "string", example: "a3f9c021", description: "url 的 SHA-256 前 8 碼，與職缺 id 相同" },
    job:       BOARD_JOB_SNAPSHOT_SCHEMA,
    status:    BOARD_STATUS_SCHEMA,
    notes:     { type: "string", example: "已寄履歷" },
    history:   { type: "array", items: { type: "object", properties: { status: BOARD_STATUS_SCHEMA, at: { type: "string", example: "2026-12-05T08:00:00.000Z" } } } },
    createdAt: { type: "string", example: "2026-12-01T08:00:00.000Z" },
    updatedAt: { type: "string", example: "2026-12-05T08:00:00.000Z" },
  },
};

const BOARD_CARD_RESPONSE_SCHEMA = { type: "object", properties: { ok: { type: "boolean", example: true }, data: BOARD_CARD_SCHEMA } };

const BOARD_CARD_ID_PARAM = { in: "path", name: "id", required: true, schema: { type: "string", pattern: "^[0-9a-f]{8}$" }, description: "8 碼十六進位卡片 id" };

const CRAWL_RECORD_SCHEMA = {
  type: "object",
  properties: {
    at:        { type: "string", example: "2026-12-02T08:00:00.000Z" },
    keyword:   { type: "string", example: "前端工程師" },
    providers: { type: "array", items: { type: "string" }, example: ["yourator", "taiwanjobs"] },
    pages:     { type: "number", example: 1 },
    count:     { type: "number", example: 42, description: "本次爬到的職缺數" },
    newCount:  { type: "number", example: 5, description: "本次第一次出現的職缺數" },
  },
};

const KEYWORD_QUERY_PARAM = {
  in: "query",
  name: "keyword",
  required: false,
  schema: { type: "string", maxLength: 100 },
  description: "只取曾以此關鍵字爬到的職缺（不分大小寫）；省略則回傳全部",
};

const errorResponse = (description: string) => ({
  description,
  content: {
    "application/json": {
      schema: { type: "object", properties: { ok: { type: "boolean", example: false }, error: { type: "string" } } },
    },
  },
});

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Talentive Service API",
    version: "1.1.0",
    description:
      "職缺爬蟲服務 API — 支援 Yourator 與台灣就業通（資訊類職缺）。每次爬取結果會累積保存，" +
      "超過 30 天未再出現、且不在應徵看板上的職缺會被清除。",
  },
  servers: [{ url: `http://localhost:${process.env.PORT || 3000}` }],
  paths: {
    "/crawl": {
      post: {
        summary: "觸發爬蟲",
        description: "以指定關鍵字並行爬取各平台，結果合併進累積的職缺資料，並記錄一筆爬取紀錄",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  keyword:   { type: "string",        default: "前端工程師", description: "搜尋關鍵字（1–100 字元）" },
                  pages:     { type: "number",        default: 1,            description: "各 provider 抓取頁數（1–10；台灣就業通不分頁）" },
                  providers: {
                    oneOf: [
                      { type: "array", items: { type: "string", enum: ["yourator", "taiwanjobs"] } },
                      { type: "string", description: "逗號分隔字串" },
                    ],
                    default: ["yourator", "taiwanjobs"],
                    description: "指定平台清單",
                  },
                  delay:  { type: "number",  default: 700,   description: "頁面間延遲（毫秒，最小 500）" },
                  debug:  { type: "boolean", default: false, description: "啟用 debug HTML 快照" },
                },
              },
              example: { keyword: "資料工程師", pages: 2, providers: ["yourator", "taiwanjobs"] },
            },
          },
        },
        responses: {
          "200": {
            description: "爬取成功",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok:         { type: "boolean", example: true },
                    durationMs: { type: "number",  example: 24432 },
                    keyword:    { type: "string",  example: "資料工程師" },
                    count:      { type: "number",  example: 42 },
                    newCount:   { type: "number",  example: 5 },
                    data:       { type: "array", items: BASE_JOB_SCHEMA },
                  },
                },
              },
            },
          },
          "400": errorResponse("請求參數不合法"),
          "409": {
            description: "爬蟲執行中（請稍後再試）",
            content: {
              "application/json": {
                schema: { type: "object", properties: { ok: { type: "boolean", example: false }, message: { type: "string" } } },
              },
            },
          },
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
    "/jobs": {
      get: {
        summary: "取得累積的職缺",
        description: "回傳累積保存的職缺（最近一次被爬到的排前面）；尚無資料時回傳 []",
        parameters: [KEYWORD_QUERY_PARAM],
        responses: {
          "200": {
            description: "職缺陣列",
            content: { "application/json": { schema: { type: "array", items: STORED_JOB_SCHEMA } } },
          },
          "400": errorResponse("keyword 參數不合法"),
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
    "/keywords": {
      get: {
        summary: "取得爬過的關鍵字",
        description: "依最近爬取時間排序，附帶目前保存的職缺數與爬取次數",
        responses: {
          "200": {
            description: "關鍵字摘要",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", example: true },
                    data: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          keyword:       { type: "string", example: "前端工程師" },
                          jobCount:      { type: "number", example: 42 },
                          crawlCount:    { type: "number", example: 3 },
                          lastCrawledAt: { type: "string", example: "2026-12-02T08:00:00.000Z" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
    "/health": {
      get: {
        summary: "健康狀態",
        responses: {
          "200": {
            description: "服務狀態",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok:      { type: "boolean", example: true },
                    running: { type: "boolean", example: false },
                    last:    { ...CRAWL_RECORD_SCHEMA, nullable: true, description: "最近一次爬取紀錄；從未爬取過為 null" },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/charts": {
      get: {
        summary: "取得圖表統計資料",
        description: "聚合累積的職缺，回傳三張圖表所需統計：來源平台比例、前端技術標籤 Top 3、工作地點分佈，附帶最後爬取時間戳",
        parameters: [KEYWORD_QUERY_PARAM],
        responses: {
          "200": {
            description: "圖表統計資料",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", example: true },
                    data: {
                      type: "object",
                      properties: {
                        platforms: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              platform: { type: "string", enum: ["yourator", "taiwanjobs"], example: "yourator" },
                              count: { type: "number", example: 42 },
                            },
                          },
                        },
                        tags: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              tag: { type: "string", example: "Vue" },
                              count: { type: "number", example: 30 },
                            },
                          },
                        },
                        locations: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              location: { type: "string", example: "台北市" },
                              count: { type: "number", example: 20 },
                            },
                          },
                        },
                        lastCrawledAt: { type: "string", nullable: true, example: "2026-04-12T08:00:00.000Z" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": errorResponse("keyword 參數不合法"),
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
    "/board": {
      get: {
        summary: "取得看板上的全部卡片",
        responses: {
          "200": { description: "卡片陣列", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean", example: true }, data: { type: "array", items: BOARD_CARD_SCHEMA } } } } } },
          "500": errorResponse("board.json 損壞或伺服器錯誤（不會覆寫檔案）"),
        },
      },
    },
    "/board/cards": {
      post: {
        summary: "把職缺加入看板（狀態為 interested）",
        description: "卡片 id 由伺服器以 url 計算（SHA-256 前 8 碼）。需 x-api-key（若有設定 API_KEY）。",
        requestBody: { required: true, content: { "application/json": { schema: BOARD_JOB_SNAPSHOT_SCHEMA } } },
        responses: {
          "201": { description: "新增成功", content: { "application/json": { schema: BOARD_CARD_RESPONSE_SCHEMA } } },
          "400": errorResponse("欄位缺少或不是字串、url 不是合法的 http(s) 網址"),
          "401": errorResponse("未授權"),
          "409": { description: "職缺已在看板上，data 為既有卡片", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean", example: false }, error: { type: "string" }, data: BOARD_CARD_SCHEMA } } } } },
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
    "/board/cards/{id}": {
      patch: {
        summary: "更新卡片的狀態或備註",
        description: "狀態改變時在 history 追加一筆；與目前相同時不追加。需 x-api-key（若有設定 API_KEY）。",
        parameters: [BOARD_CARD_ID_PARAM],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", minProperties: 1, properties: { status: BOARD_STATUS_SCHEMA, notes: { type: "string", maxLength: 2000 } } } } } },
        responses: {
          "200": { description: "更新成功", content: { "application/json": { schema: BOARD_CARD_RESPONSE_SCHEMA } } },
          "400": errorResponse("id 格式或 body 不合法"),
          "401": errorResponse("未授權"),
          "404": errorResponse("看板上沒有這張卡片"),
          "500": errorResponse("伺服器錯誤"),
        },
      },
      delete: {
        summary: "從看板移除卡片（冪等）",
        parameters: [BOARD_CARD_ID_PARAM],
        responses: {
          "200": { description: "移除成功（或原本不存在）", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean", example: true } } } } } },
          "400": errorResponse("id 格式不合法"),
          "401": errorResponse("未授權"),
          "500": errorResponse("伺服器錯誤"),
        },
      },
    },
  },
};
