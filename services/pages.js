/** One page of a query: { items, pagination }. `find` must match `filter`. */
export const pageOf = async (model, filter, { page = 1, limit = 12, build = (find) => find }) => {
  const [items, total] = await Promise.all([
    build(model.find(filter)).skip((page - 1) * limit).limit(limit),
    model.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(total / limit);
  return { items, pagination: { page, limit, total, totalPages, hasNext: page < totalPages } };
};
