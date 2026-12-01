# 4. API documentation with Swagger and the Nest CLI plugin

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** Aliaksei Badnarchuk

## Context

The API needs a machine-readable contract (OpenAPI) for two reasons:

1. Developers need interactive docs to explore and try the endpoints.
2. The React frontend will generate its API types from the OpenAPI document, so the document must match what the API really returns.
   Options considered:

3. **No documentation** — the frontend writes types by hand and they drift from the API.
4. **Hand-written `openapi.yaml`** — a separate file that has to be kept in sync with the code manually.
5. **`@nestjs/swagger` with `@ApiProperty()` on every DTO field** — the document is generated from code, but every field is annotated twice (TypeScript type + decorator).
6. **`@nestjs/swagger` with the Nest CLI plugin** — the document is generated from code; the plugin reads TypeScript types, `class-validator` decorators and JSDoc comments at build time.

## Decision

We use `@nestjs/swagger` with the CLI plugin (`nest-cli.json`):

- Options: `classValidatorShim: true` (rules like `@MaxLength` appear in the schema) and `introspectComments: true` (JSDoc comments become descriptions).
- `@ApiProperty()` is written by hand only where the plugin cannot infer the type, e.g. `message: string | string[]` in `ErrorResponseDto` (`oneOf`).
- **Response DTOs are separate from Prisma models** (`FolderDto`, `HealthDto`, `ReadinessDto`). The API contract does not change when the DB schema changes, and internal fields (e.g. `passwordHash`) can never leak into the docs or responses by accident.
- **One error format** for all endpoints: `ErrorResponseDto`, produced by the global `AllExceptionsFilter`, and referenced in every `@Api*Response` for 4xx/5xx.
- Every endpoint documents all responses it can actually return (2xx, 400, 404, 503). A `204 No Content` response has no body type.
- Swagger UI is served at `/api/docs` (JSON at `/api/docs-json`) **only when `NODE_ENV !== 'production'`**.
- `pnpm --filter api openapi` exports `openapi.json` without a database connection (`NestFactory.create(..., { preview: true })`). The file is generated, so it is git-ignored.
- `UpdateFolderDto` uses `PartialType` from `@nestjs/swagger` (not `@nestjs/mapped-types`), so optional fields are reflected in the document.

## Consequences

**Positive**

- Single source of truth: the docs are generated from the same code that handles requests, so they cannot silently drift.
- DTOs stay short: no duplicated type information in decorators.
- Validation rules (`maxLength`, `enum`, required fields) are visible to API consumers.
- The frontend can generate types from `openapi.json` and get compile-time errors when the API changes.
- Production does not expose the internal API structure.
  **Negative**

- The plugin works only in `nest build` / `nest start`. In Vitest, DTO schemas are empty (`properties: {}`), so e2e tests can only check that the document is served and lists the paths — schemas are checked manually in `/api/docs` and later by the generated frontend types.
- "Magic": metadata is added at build time and is not visible in the source code, which can be confusing when debugging.
- Response decorators (`@ApiOkResponse`, `@ApiNotFoundResponse`, …) are still written by hand; a missing or wrong one makes the contract incorrect without any compiler error.
- Extra dependency (`swagger-ui-dist`, which pulls in `@scarf/scarf` telemetry; its build script is disabled in `allowBuilds`).
  **Revisit when**

- The frontend type generation shows gaps in the document.
- Vitest gets a way to run the Nest CLI plugin (e.g. via an SWC/TS transformer), so schemas can be tested automatically.
- We need a public API, then API versioning and production docs behind auth should be considered.
