# Architecture & data model

```mermaid
flowchart LR
  B[Browser: React SPA<br/>canvas game engine] -- "REST /api (httpOnly JWT cookie)" --> A[Express API<br/>routes → controllers → models]
  A --> M[(MongoDB)]
  A -. cache-aside .-> R[(Redis / memory fallback)]
  A -- "child process + limits" --> S[Code sandbox<br/>node vm / python]
  A -.-> L[Rate limiter 429]
```

```mermaid
erDiagram
  USER ||--|| PLAYER_PROGRESS : has
  USER ||--|| WORLD_STATE : has
  USER ||--o{ INVENTORY_ITEM : owns
  USER ||--o{ ATTEMPT : submits
  USER ||--o{ REWARD_CLAIM : "earns once per quest"
  QUEST ||--o{ ATTEMPT : receives
  QUEST ||--o{ REWARD_CLAIM : rewards
  QUEST }o--o{ QUEST : prerequisites
  USER { string username UK  string email UK  string passwordHash  string role }
  QUEST { string qid UK  string region  string giver  string source  number xp  json tests  json hidden  json restoration }
  PLAYER_PROGRESS { number xp  number fragments  array completed  map questStates  array achievements }
  WORLD_STATE { map flags  map regions }
  REWARD_CLAIM { objectId userId  string qid  UK "userId+qid" }
  INVENTORY_ITEM { objectId userId  string itemId  UK "userId+itemId" }
  ATTEMPT { string qid  string language  string status  string code }
```
Folder layout: `server/src/{routes,controllers,models.js,middleware.js,config.js}`; the game engine is `client/src/game/*`.
