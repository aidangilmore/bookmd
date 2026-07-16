defmodule BookMDWeb.ErrorJSONTest do
  use BookMDWeb.ConnCase, async: true

  test "renders 404" do
    assert BookMDWeb.ErrorJSON.render("404.json", %{}) == %{
             error: %{code: "NOT_FOUND", message: "Resource not found."}
           }
  end

  test "renders 500" do
    assert BookMDWeb.ErrorJSON.render("500.json", %{}) == %{
             error: %{code: "INTERNAL_ERROR", message: "Internal server error."}
           }
  end
end
