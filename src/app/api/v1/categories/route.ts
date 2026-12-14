import { getCategories } from "@/services/productService";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET() {
  try {
    const categories = await getCategories();
    return apiSuccess({ categories }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
