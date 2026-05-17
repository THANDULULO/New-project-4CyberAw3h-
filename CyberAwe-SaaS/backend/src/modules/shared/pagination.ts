import { z } from "zod";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50)
});

export type PaginationInput = z.infer<typeof paginationQuerySchema>;

export function getPagination(input: PaginationInput) {
  const page = input.page;
  const pageSize = input.pageSize;

  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize
  };
}

export function buildPaginationMeta(total: number, input: PaginationInput) {
  const totalPages = Math.max(1, Math.ceil(total / input.pageSize));

  return {
    page: input.page,
    pageSize: input.pageSize,
    total,
    totalPages,
    hasNextPage: input.page < totalPages,
    hasPreviousPage: input.page > 1
  };
}
