package io.github.adambench.languagelearner;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedTextPlugin.class);
        if (savedInstanceState == null) SharedTextPlugin.keep(getIntent());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        SharedTextPlugin.keep(intent);
        super.onNewIntent(intent);
    }
}
