import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { updateArrangementCache } from "./projectTodayCache";
import { moveCachedEvent } from "./scheduleRangeUpdate";

it("moves a project card across today, warehouse and board and rolls back only its arrangement", () => {
  const client = new QueryClient();
  const card = { id:"a", project_id:"p", title:"original", status:"todo", today_date:null, projects:{name:"Project",status:"active"} };
  client.setQueryData(["projects","warehouse"],[card]);
  client.setQueryData(["project_tasks","p"],[card]);
  client.setQueryData(["projects","today","2026-11-27"],[]);
  const restore = updateArrangementCache(client,{id:"a",projectId:"p",action:"add"},"2026-11-27");
  for (const key of [["projects","warehouse"],["projects","today","2026-11-27"],["project_tasks","p"]]) {
    expect(client.getQueryData(key)).toMatchObject([{id:"a",today_date:"2026-11-27"}]);
  }
  client.setQueryData(["projects","warehouse"],[{...card,today_date:"2026-11-27",title:"edited"}]);
  restore?.();
  expect(client.getQueryData(["projects","warehouse"])).toMatchObject([{title:"edited",today_date:null}]);
  expect(client.getQueryData(["projects","today","2026-11-27"])).toEqual([]);
  client.clear();
});

it("reassigns a dragged calendar event to the right ranges and keeps other events on rollback", () => {
  const client = new QueryClient();
  const first = ["schedule","range","2026-11-01","2026-11-08"];
  const second = ["schedule","range","2026-11-08","2026-11-15"];
  const row = {id:"event",start_time:"2026-11-02T08:00:00Z",end_time:"2026-11-02T09:00:00Z"};
  client.setQueryData(first,[row]);
  client.setQueryData(second,[]);
  const restore = moveCachedEvent(client,row.id,{start_time:"2026-11-09T09:00:00Z",end_time:"2026-11-09T10:00:00Z"});
  expect(client.getQueryData(first)).toEqual([]);
  expect(client.getQueryData(second)).toMatchObject([{id:"event"}]);
  const other = {...row,id:"other"};
  client.setQueryData(first,[other]);
  restore();
  expect(client.getQueryData(first)).toEqual([other,row]);
  expect(client.getQueryData(second)).toEqual([]);
  client.clear();
});
