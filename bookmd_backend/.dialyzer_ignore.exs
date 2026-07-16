[
  # Ecto Repo operations — dialyzer cannot see through the DB adapter.
  {"lib/book_md/mailer.ex", :no_return},
  {"lib/book_md/outbox/processor.ex", :no_return},
  # Swoosh deliver/1 — dialyzer cannot resolve the macro-generated function.
  {"lib/book_md/mailer.ex", :invalid_contract, 15}
]
