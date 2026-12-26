package app.clearspot.widget;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/** Draws the widget again once a background check has written its text. */
public class WidgetWorker extends Worker {
    public WidgetWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull
    @Override
    public Result doWork() {
        SunWidgetProvider.refresh(getApplicationContext());
        return Result.success();
    }
}
